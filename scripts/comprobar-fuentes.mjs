#!/usr/bin/env node
// Comprueba, con red, que el catálogo del boletín (server/boletin/catalogo.mjs) devuelve contenido reciente:
//  · cada canal RSS/Atom: novedades, fecha más reciente y días que cubre;
//  · PubMed: resultados de los últimos 30 días de cada especialidad y tema (máx. 3 peticiones por segundo);
//  · cada tema (y especialidad): candidatos de los últimos 30 días en sus canales dedicados y filtrados;
//  · fuentes independientes con candidatos (editores distintos; PubMed cuenta como una): cada especialidad,
//    PubMed y al menos otra; cada tema, al menos 3. Así un canal bloqueado nunca deja nada vacío.
// Como el motor, las novedades sin fecha cuentan como recientes; un canal es viejo si lo último tiene más de 60 días.
// Termina con código 1 si hay problemas. No se ejecuta en CI.
// Uso: node scripts/comprobar-fuentes.mjs [texto] [--detalle] [--sin-pubmed]
//   texto         solo las especialidades y temas cuyo nombre lo contenga (sin tildes ni mayúsculas)
//   --detalle     lista los titulares que encuentra cada tema en los canales
//   --sin-pubmed  no consulta PubMed
// Variables opcionales: NCBI_API_KEY y NCBI_EMAIL (las recomienda NCBI).
// Detrás de un proxy (HTTPS_PROXY), Node 22 no lo usa por defecto: NODE_USE_ENV_PROXY=1 node scripts/comprobar-fuentes.mjs
import { FILTRO_PUBMED, FUENTES, ESPECIALIDADES, TEMAS } from '../server/boletin/catalogo.mjs';
import { TEMAS as CATEGORIA } from '../server/datos.mjs';

const DIAS = 30, VIEJO = 60, MIN_PUBMED = 5, MIN_TEMA = 3, MIN_EDITORES = { especialidad: 2, tema: 3 }, PAUSA_NCBI = 350;
// El mismo agente, honesto, que usa el servidor (server/boletin/rss.mjs). Un canal que lo rechace (403/429) no está disponible.
const UA = 'Mozilla/5.0 (compatible; Nuberu/1.0; boletín para profesionales sanitarios)';
const DESDE = Date.now() - DIAS * 864e5;
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dormir = ms => new Promise(r => setTimeout(r, ms));
const dia = t => t ? new Date(t).toISOString().slice(0, 10) : '—';
const col = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s.padEnd(n); };
const der = (s, n) => String(s).padStart(n);

const args = process.argv.slice(2);
const detalle = args.includes('--detalle'), sinPubmed = args.includes('--sin-pubmed');
const filtro = norm(args.find(a => !a.startsWith('--')) || '');
const elegir = obj => Object.entries(obj).filter(([n]) => !filtro || norm(n).includes(filtro));
const especialidades = elegir(ESPECIALIDADES), temas = elegir(TEMAS);

// ── Canales RSS/Atom (expresiones regulares sencillas, sin dependencias) ──────────────────────────────
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const entidad = (m, e) => {
  if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m;
  try { return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)); } catch { return ' '; }
};
const sinEtiquetas = s => s.replace(/<[^>]*>/g, ' ');
const plano = s => sinEtiquetas(sinEtiquetas((s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/&(#x[\da-f]+|#\d+|\w+);/gi, entidad)).replace(/\s+/g, ' ').trim();
const etiqueta = (b, ...ts) => {
  for (const t of ts) { const m = b.match(new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`, 'i')); if (m && plano(m[1])) return plano(m[1]); }
  return '';
};
const enlace = b => etiqueta(b, 'link') || b.match(/<link\b[^>]*rel="alternate"[^>]*href="([^"]+)"/i)?.[1] || b.match(/<link\b[^>]*href="([^"]+)"/i)?.[1] || etiqueta(b, 'guid', 'id');

const MESES = { enero: 'Jan', febrero: 'Feb', marzo: 'Mar', abril: 'Apr', mayo: 'May', junio: 'Jun', julio: 'Jul', agosto: 'Aug', septiembre: 'Sep', setiembre: 'Sep', octubre: 'Oct', noviembre: 'Nov', diciembre: 'Dec' };
function leerFecha(s) {
  if (!s) return null;
  let t = Date.parse(s);
  if (Number.isNaN(t)) t = Date.parse(s.replace(/\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo),?/gi, '').replace(/\bde\b/gi, ' ').replace(/[a-záéíóú]+/gi, m => MESES[m.toLowerCase()] || m));
  return Number.isNaN(t) ? null : t;
}

function leerNovedades(xml) {
  return [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(([, , b]) => {
    const fecha = leerFecha(etiqueta(b, 'pubDate', 'dc:date', 'published', 'updated'));
    const categorias = [...b.matchAll(/<category\b([^>]*?)(?:\/>|>([\s\S]*?)<\/category>)/gi)].map(m => plano(m[2] || m[1].match(/term="([^"]*)"/)?.[1])).filter(Boolean);
    return { titulo: etiqueta(b, 'title'), resumen: etiqueta(b, 'description', 'summary', 'content:encoded', 'content'), categorias, enlace: enlace(b), fecha };
  }).filter(it => it.titulo);
}

async function descargar(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5' }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) { const cuerpo = (await r.text().catch(() => '')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); throw new Error(`HTTP ${r.status}${cuerpo ? ` («${cuerpo}»)` : ''}`); }
  const bytes = new Uint8Array(await r.arrayBuffer());
  const prologo = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
  const cs = (r.headers.get('content-type') || '').match(/charset=["']?([\w-]+)/i)?.[1] || prologo.match(/encoding=["']([\w-]+)/i)?.[1] || 'utf-8';
  try { return new TextDecoder(cs).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}

async function leerCanal(id, intento = 0) {
  const f = FUENTES[id];
  try {
    const xml = await descargar(f.url);
    // Algunos sitios devuelven a veces una página HTML (desafío anti-bots) en lugar del canal
    if (!/<(rss|feed|rdf:RDF)\b/i.test(xml.slice(0, 3000))) throw new Error(/<html/i.test(xml.slice(0, 500)) ? 'devuelve HTML, no RSS/Atom (¿desafío anti-bots?)' : 'no es RSS/Atom');
    const todas = leerNovedades(xml);
    const novedades = todas.filter(it => !(f.excluir && f.excluir.test(`${it.titulo} ${it.categorias.join(' ')}`)));
    const fechas = novedades.map(it => it.fecha).filter(Boolean).sort((a, b) => b - a);
    const cabecera = xml.slice(0, Math.max(0, xml.search(/<(item|entry)\b/i)));
    const delCanal = leerFecha(etiqueta(cabecera, 'lastBuildDate', 'pubDate', 'updated', 'dc:date'));
    return { id, novedades, total: todas.length, excluidas: todas.length - novedades.length, recientes: fechas.filter(t => t >= DESDE).length, ultima: fechas[0] || delCanal, primera: fechas.at(-1), sinFecha: novedades.length - fechas.length };
  } catch (e) {
    if (!intento) { await dormir(3000); return leerCanal(id, 1); } // un reintento: los fallos pasajeros no son problemas
    return { id, error: e.cause?.code || e.message, novedades: [] };
  }
}

async function enParalelo(lista, n, fn) {
  const res = [];
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => { while (i < lista.length) { const k = i++; res[k] = await fn(lista[k]); } }));
  return res;
}

// ── PubMed (E-utilities): solo el recuento, con la ventana y el filtro que usa el motor ────────────────
let ultimaPeticion = 0;
async function contarPubmed(q) {
  const p = { db: 'pubmed', retmode: 'json', retmax: '0', datetype: 'edat', reldate: String(DIAS), tool: 'nuberu', term: `(${q}) AND ${FILTRO_PUBMED}` };
  if (process.env.NCBI_API_KEY) p.api_key = process.env.NCBI_API_KEY;
  if (process.env.NCBI_EMAIL) p.email = process.env.NCBI_EMAIL;
  for (let intento = 0; ; intento++) {
    await dormir(Math.max(0, ultimaPeticion + PAUSA_NCBI - Date.now()));
    ultimaPeticion = Date.now();
    try {
      // POST: algunas consultas son largas para una URL
      const r = await fetch('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi', { method: 'POST', body: new URLSearchParams(p), signal: AbortSignal.timeout(30_000) });
      if ((r.status === 429 || r.status >= 500) && intento < 3) { await dormir(2000 * (intento + 1)); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = (await r.json()).esearchresult;
      if (!j || j.ERROR) throw new Error(j?.ERROR || 'respuesta sin esearchresult');
      const { errorlist: e = {}, warninglist: w = {} } = j;
      const noEncontrado = [...(e.phrasesnotfound || []), ...(e.fieldsnotfound || []), ...(w.quotedphrasesnotfound || [])];
      return { n: Number(j.count), noEncontrado, ignorado: w.phrasesignored || [] };
    } catch (err) {
      if (intento < 3) { await dormir(2000 * (intento + 1)); continue; }
      return { n: 0, error: err.message, noEncontrado: [], ignorado: [] };
    }
  }
}

// ── Candidatos de los canales, como el motor: dedicadas enteras y fuentes filtradas por palabras ───────
function candidatos(def, canales) {
  const vistos = new Set(), lista = [];
  const meter = (id, it) => { const k = it.enlace || it.titulo; if (!vistos.has(k)) { vistos.add(k); lista.push({ id, ...it }); } };
  const reciente = it => !it.fecha || it.fecha >= DESDE; // el motor da por recientes las que no tienen fecha
  for (const id of def.dedicadas || []) for (const it of canales[id].novedades) if (reciente(it)) meter(id, it);
  for (const id of def.fuentes || []) for (const it of canales[id].novedades) {
    if (reciente(it) && def.palabras.test(`${it.titulo} ${it.resumen.slice(0, 600)} ${it.categorias.join(' ')}`)) meter(id, it);
  }
  return lista;
}

const editor = id => {
  const p = new URL(FUENTES[id].url).hostname.split('.');
  return p.slice(/^(co|com|org|gob|gov|ac)$/.test(p.at(-2)) && p.at(-1).length === 2 ? -3 : -2).join('.');
};
const contarEditores = (rss, conPubmed) => new Set(rss.map(it => editor(it.id))).size + (conPubmed ? 1 : 0);

// ── Comprobación ───────────────────────────────────────────────────────────────────────────────────────
const problemas = [], avisos = [];
const usados = new Set([...especialidades, ...temas].flatMap(([, d]) => [...(d.fuentes || []), ...(d.dedicadas || [])]));
const ids = filtro ? Object.keys(FUENTES).filter(id => usados.has(id)) : Object.keys(FUENTES);
for (const id of Object.keys(FUENTES)) if (!filtro && !usados.has(id)) avisos.push(`Canal sin uso en el catálogo: ${id}`);

console.log(`Comprobando ${ids.length} canales…`);
const canales = Object.fromEntries((await enParalelo(ids, 8, leerCanal)).map(c => [c.id, c]));
console.log(`\nCANALES (últimos ${DIAS} días)\n${col('canal', 22)}${der('novedades', 10)}${der('recientes', 10)}${der('última', 12)}${der('días', 6)}  notas`);
for (const id of ids) {
  const c = canales[id];
  if (c.error) { console.log(`${col(id, 22)}${der('—', 10)}${der('—', 10)}${der('—', 12)}${der('—', 6)}  ERROR ${c.error}`); problemas.push(`Canal ${id}: no responde (${c.error})`); continue; }
  const cubre = c.primera ? Math.round((c.ultima - c.primera) / 864e5) : '—';
  const notas = [c.excluidas && `${c.excluidas} excluidas`, c.sinFecha && `${c.sinFecha} sin fecha${c.primera ? '' : ' (fecha del canal)'}`].filter(Boolean).join(', ');
  console.log(`${col(id, 22)}${der(c.novedades.length, 10)}${der(c.recientes, 10)}${der(dia(c.ultima), 12)}${der(cubre, 6)}  ${notas}`);
  if (!c.novedades.length) problemas.push(`Canal ${id}: sin novedades`);
  else if (!c.ultima) avisos.push(`Canal ${id}: ni las novedades ni el canal tienen fecha; no se puede comprobar que esté al día`);
  else if (c.ultima < Date.now() - VIEJO * 864e5) problemas.push(`Canal ${id}: viejo, lo último es del ${dia(c.ultima)}`);
  else if (c.recientes < 3 && !c.sinFecha) avisos.push(`Canal ${id}: solo ${c.recientes} novedades en los últimos ${DIAS} días`);
}

const pubmed = {};
if (!sinPubmed) {
  const conConsulta = [...especialidades, ...temas].filter(([, d]) => d.pubmed);
  console.log(`\nConsultando PubMed (${conConsulta.length} consultas, unos ${Math.ceil(conConsulta.length * PAUSA_NCBI / 1000)} s)…`);
  for (const [n, d] of conConsulta) {
    const r = pubmed[n] = await contarPubmed(d.pubmed);
    if (r.error) problemas.push(`PubMed «${n}»: ${r.error}`);
    if (r.noEncontrado.length) problemas.push(`PubMed «${n}»: términos que PubMed no encuentra: ${r.noEncontrado.join(' · ')}`);
    if (r.ignorado.length) avisos.push(`PubMed «${n}»: PubMed ignora ${r.ignorado.join(' · ')}`);
  }
}
const pm = n => sinPubmed ? '—' : pubmed[n] ? pubmed[n].n : '—';

if (especialidades.length) {
  console.log(`\nESPECIALIDADES (últimos ${DIAS} días; «editores»: fuentes independientes con candidatos, PubMed incluido)\n${col('especialidad', 48)}${der('pubmed', 8)}${der('canales', 9)}${der('editores', 10)}`);
  for (const [n, d] of especialidades) {
    const rss = candidatos(d, canales);
    const editores = contarEditores(rss, sinPubmed || pubmed[n]?.n > 0);
    console.log(`${col(n, 48)}${der(pm(n), 8)}${der(rss.length, 9)}${der(editores, 10)}`);
    if (!sinPubmed && pubmed[n].n < MIN_PUBMED) problemas.push(`Especialidad «${n}»: ${pubmed[n].n} resultados en PubMed en ${DIAS} días (mínimo ${MIN_PUBMED})`);
    if (editores < MIN_EDITORES.especialidad) problemas.push(`Especialidad «${n}»: solo ${editores} fuente(s) independiente(s) con candidatos (mínimo ${MIN_EDITORES.especialidad}: PubMed y otra)`);
  }
}

if (temas.length) {
  console.log(`\nTEMAS (últimos ${DIAS} días; «editores»: fuentes independientes con candidatos, PubMed incluido)\n${col('tema', 36)}${der('pubmed', 8)}${der('canales', 9)}${der('total', 8)}${der('editores', 10)}  por canal`);
  for (const [n, d] of temas) {
    const rss = candidatos(d, canales);
    const porCanal = Object.entries(rss.reduce((a, it) => ({ ...a, [it.id]: (a[it.id] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).map(([id, k]) => `${id} ${k}`).join(', ');
    const total = (pubmed[n]?.n || 0) + rss.length;
    // Sin consultar PubMed se da por buena la consulta (cuenta como fuente)
    const editores = contarEditores(rss, d.pubmed && (sinPubmed || pubmed[n]?.n > 0));
    console.log(`${col(n, 36)}${der(d.pubmed ? pm(n) : '·', 8)}${der(rss.length, 9)}${der(sinPubmed && d.pubmed ? '—' : total, 8)}${der(editores, 10)}  ${porCanal}`);
    if (detalle) for (const it of rss.slice(0, 15)) console.log(`      ${dia(it.fecha)} ${col(it.id, 18)} ${it.titulo.slice(0, 110)}`);
    if (!(sinPubmed && d.pubmed) && total < MIN_TEMA) problemas.push(`Tema «${n}»: ${total} candidatos en ${DIAS} días (mínimo ${MIN_TEMA})`);
    if (editores < MIN_EDITORES.tema) problemas.push(`Tema «${n}»: solo ${editores} fuente(s) independiente(s) con candidatos (mínimo ${MIN_EDITORES.tema})`);
    // Los temas personales deberían alimentarse sobre todo de medios y divulgación, no solo de PubMed
    if (['bienestar', 'ocio'].includes(CATEGORIA.get(n)) && rss.length < MIN_TEMA) avisos.push(`Tema «${n}»: solo ${rss.length} candidatos en canales (depende de PubMed)`);
  }
}

console.log(`\nComprobados: ${ids.length} canales, ${especialidades.length} especialidades y ${temas.length} temas${sinPubmed ? ' (sin PubMed)' : ''}.`);
if (avisos.length) console.log(`\nAvisos (${avisos.length}):\n${avisos.map(a => `  · ${a}`).join('\n')}`);
console.log(problemas.length ? `\nPROBLEMAS (${problemas.length}):\n${problemas.map(p => `  · ${p}`).join('\n')}` : '\nSin problemas.');
process.exitCode = problemas.length ? 1 : 0;
