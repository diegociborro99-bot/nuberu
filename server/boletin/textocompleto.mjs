// Texto completo en abierto para los resúmenes Tormenta: si un artículo de PubMed está en el subconjunto de acceso
// abierto de Europe PMC (licencias que permiten reutilizarlo), la IA lee lo esencial del texto completo en vez de
// solo el abstract: el abstract, los resultados, la discusión y las conclusiones enteros, y la introducción y los
// métodos recortados. Sin acceso abierto, sin texto o con la red caída, se sigue con el abstract.
import { entidades } from './texto.mjs';

const API = 'https://www.ebi.ac.uk/europepmc/webservices/rest';
const UA = 'Mozilla/5.0 (compatible; Nuberu/1.0; boletín para profesionales sanitarios)';
const LIMITE = { intro: 900, metodos: 2500, otro: 1500, clave: Infinity };
const CATEGORIAS = [
  ['clave', /result|discussion|conclusion|limitation|interpretation|summary|resultado|discusi|conclusi|limitaci/i],
  ['metodos', /method|material|patients|participants|study design|design|setting|statistic|m[eé]todo|pacientes|dise[nñ]o/i],
  ['intro', /introduction|background|introducci|antecedentes/i],
];

const limpio = s => entidades(String(s).replace(/<xref\b[^>]*>[\s\S]*?<\/xref>/gi, '').replace(/<[^>]+>/g, ' ')).replace(/\s+([,.;:)])/g, '$1').replace(/([(])\s+/g, '$1').replace(/\s+/g, ' ').trim();
const recorta = (s, max) => (s.length <= max ? s : `${s.slice(0, max).replace(/\s+\S*$/, '')} […]`);

/** Texto legible de un artículo JATS (fullTextXML de Europe PMC), con lo clave entero y lo demás recortado. */
export function extraerJats(xml, { maximo = 14000 } = {}) {
  const sinRuido = String(xml).replace(/<(table-wrap|fig|ref-list|supplementary-material|disp-formula)\b[\s\S]*?<\/\1>/gi, ' ');
  const abs = sinRuido.match(/<abstract(?![^>]*abstract-type="(graphical|teaser)")[^>]*>([\s\S]*?)<\/abstract>/i)?.[2] || '';
  const resumen = limpio(abs.replace(/<title>([\s\S]*?)<\/title>/gi, ' $1: ').replace(/:\s*:/g, ':'));
  const cuerpo = sinRuido.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || '';
  // títulos y párrafos por orden; un subapartado sin categoría propia hereda la del apartado en el que está
  const secciones = [];
  let actual = null, categoria = 'otro';
  for (const [trozo] of cuerpo.matchAll(/<title>[\s\S]*?<\/title>|<p\b[^>]*>[\s\S]*?<\/p>/gi)) {
    if (/^<title>/i.test(trozo)) {
      const titulo = limpio(trozo);
      const propia = CATEGORIAS.find(([, re]) => re.test(titulo))?.[0];
      if (propia || !actual) { categoria = propia || 'otro'; actual = { titulo, categoria, texto: '' }; secciones.push(actual); }
      continue;
    }
    if (!actual) { actual = { titulo: '', categoria, texto: '' }; secciones.push(actual); }
    actual.texto += `${limpio(trozo)}\n`;
  }
  if (!secciones.some(s => s.texto.trim())) return '';
  const partes = secciones.filter(s => s.texto.trim()).map(s => `${s.titulo ? `## ${s.titulo}\n` : ''}${recorta(s.texto.trim(), LIMITE[s.categoria])}`);
  let texto = [resumen && `Resumen: ${resumen}`, ...partes].filter(Boolean).join('\n\n');
  // si aún es largo, lo que sobra sale de la introducción, los métodos y lo demás, nunca de lo clave
  for (const cat of ['intro', 'otro', 'metodos']) {
    if (texto.length <= maximo) break;
    texto = [resumen && `Resumen: ${resumen}`, ...secciones.filter(s => s.texto.trim()).map(s => {
      const max = s.categoria === cat || (cat === 'metodos' && s.categoria !== 'clave') ? 400 : LIMITE[s.categoria];
      return `${s.titulo ? `## ${s.titulo}\n` : ''}${recorta(s.texto.trim(), max)}`;
    })].filter(Boolean).join('\n\n');
  }
  return recorta(texto, maximo - 4);
}

/**
 * Devuelve tc(articulo) → { texto, licencia, pmcid } o null. Solo artículos de PubMed («pubmed:PMID») en acceso abierto.
 * Lo encontrado y lo que no tiene acceso abierto se recuerda (cache { get, set }); los fallos de red, no.
 */
export function crearTextoCompleto({ fetch = globalThis.fetch, cache = null, registro = console, maximo = 14000 } = {}) {
  const memoria = new Map(), enCurso = new Map();
  const almacen = cache || { get: k => memoria.get(k), set: (k, v) => memoria.set(k, v) };
  const pedir = async url => {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json, application/xml' }, signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.text();
  };
  async function buscar(pmid) {
    const clave = `tc:${pmid}`, guardado = almacen.get(clave);
    if (guardado) return guardado.texto ? guardado : null;
    try {
      const d = JSON.parse(await pedir(`${API}/search?query=EXT_ID:${pmid}%20AND%20SRC:MED&resultType=core&format=json`));
      const a = (d.resultList?.result || []).find(x => String(x.pmid) === pmid);
      if (!a || a.isOpenAccess !== 'Y' || !/^PMC\d+$/.test(a.pmcid || '')) { almacen.set(clave, { no: true }); return null; }
      const texto = extraerJats(await pedir(`${API}/${a.pmcid}/fullTextXML`), { maximo });
      if (!texto) { almacen.set(clave, { no: true }); return null; }
      const r = { texto, licencia: a.license || 'acceso abierto', pmcid: a.pmcid };
      almacen.set(clave, r);
      return r;
    } catch (e) {
      registro.warn(`Texto completo de PubMed ${pmid}: no disponible (${e.message}); se usa el abstract.`);
      return null;
    }
  }
  return art => {
    const pmid = String(art?.id || '').match(/^pubmed:(\d+)$/)?.[1];
    if (!pmid) return Promise.resolve(null);
    if (!enCurso.has(pmid)) enCurso.set(pmid, buscar(pmid).finally(() => enCurso.delete(pmid)));
    return enCurso.get(pmid);
  };
}
