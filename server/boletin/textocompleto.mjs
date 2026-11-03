// Texto completo en abierto para los resúmenes Tormenta: si un artículo de PubMed está en el subconjunto de acceso
// abierto de Europe PMC (licencias que permiten reutilizarlo), la IA lee lo esencial del texto completo en vez de
// solo el abstract: el abstract, los resultados, la discusión, las limitaciones y las conclusiones, y la introducción
// y los métodos recortados. Sin acceso abierto, sin texto o con la red caída, se sigue con el abstract.
import { entidades } from './texto.mjs';

const API = 'https://www.ebi.ac.uk/europepmc/webservices/rest';
const UA = 'Mozilla/5.0 (compatible; Nuberu/1.0; boletín para profesionales sanitarios)';
const LIMITE = { intro: 900, metodos: 2500, otro: 1500, clave: Infinity };
const CATEGORIAS = [
  ['clave', /result|discussion|conclusion|limitation|interpretation|summary|findings|case (presentation|report|description)|recommendation|resultado|discusi|conclusi|limitaci|hallazgo|caso cl[ií]nico|recomendaci/i],
  ['metodos', /method|material|patients|participants|study design|design|setting|statistic|m[eé]todo|pacientes|dise[nñ]o/i],
  ['intro', /introduction|background|introducci|antecedentes/i],
];
// dentro de lo clave, lo que nunca se recorta: las limitaciones y las conclusiones
const PROTEGIDO = /conclusi|limitation|limitaci/i;
const RUIDO = /<(table-wrap|fig|ref-list|supplementary-material|disp-formula)(?=[\s>])[\s\S]*?<\/\1>/gi;   // el nombre exacto: <fig-count/> no es <fig>
const MINIMO_CLAVE = 600;
const PAUSA_TRAS_FALLO = 5 * 60_000, CADUCA_NO = 3 * 864e5;

const limpio = s => entidades(String(s).replace(/<xref\b[^>]*>[\s\S]*?<\/xref>/gi, '').replace(/<[^>]+>/g, ' ')).replace(/\s+([,.;:)])/g, '$1').replace(/([(])\s+/g, '$1').replace(/\s+/g, ' ').trim();
const recorta = (s, max) => (s.length <= max ? s : `${s.slice(0, max).replace(/\s+\S*$/, '')} […]`);
const categoriaDe = titulo => CATEGORIAS.find(([, re]) => re.test(titulo))?.[0] || null;

/**
 * Apartados del cuerpo según la anidación de <sec>: cada apartado de primer nivel es uno; un subapartado abre uno
 * propio solo si su título lo pide (unos métodos dentro de algo que no son métodos, o las limitaciones o las
 * conclusiones dentro de la discusión). Los demás subtítulos quedan dentro, como «### …».
 */
function apartadosJats(cuerpo) {
  const apartados = [], pila = [];
  const ancestro = (hasta = pila.length) => { for (let i = hasta - 1; i >= 0; i--) if (pila[i]) return pila[i]; return null; };
  const nuevo = (titulo, categoria) => { const a = { titulo, categoria, protegido: categoria === 'clave' && PROTEGIDO.test(titulo), texto: '' }; apartados.push(a); return a; };
  let actual = null;
  for (const [trozo] of cuerpo.matchAll(/<sec\b[^>]*>|<\/sec>|<title>[\s\S]*?<\/title>|<p\b[^>]*>[\s\S]*?<\/p>/gi)) {
    if (/^<sec\b/i.test(trozo)) { pila.push(null); actual = null; continue; }
    if (/^<\/sec>/i.test(trozo)) { pila.pop(); actual = ancestro(); continue; }
    if (/^<title>/i.test(trozo)) {
      const titulo = limpio(trozo), propia = categoriaDe(titulo), padre = ancestro(pila.length - 1);
      const propio = !padre || (propia && (padre.categoria === 'clave' ? PROTEGIDO.test(titulo) && !padre.protegido : propia !== padre.categoria));
      if (propio) actual = nuevo(titulo, propia || (padre ? padre.categoria : 'otro'));
      else { actual = padre; if (titulo) actual.texto += `### ${titulo}\n`; }
      if (pila.length) pila[pila.length - 1] = actual;
      continue;
    }
    if (!actual) {
      actual = ancestro() || nuevo('', 'otro');
      if (pila.length && !pila[pila.length - 1]) pila[pila.length - 1] = actual;
    }
    actual.texto += `${limpio(trozo)}\n`;
  }
  return apartados.filter(a => a.texto.replace(/^### .*$/gm, '').trim());
}

/** Texto legible de un artículo JATS (fullTextXML de Europe PMC), con lo clave entero y lo demás recortado. */
export function extraerJats(xml, { maximo = 14000 } = {}) {
  const sinRuido = String(xml).replace(RUIDO, ' ');
  const abs = sinRuido.match(/<abstract(?![^>]*abstract-type="(graphical|teaser)")[^>]*>([\s\S]*?)<\/abstract>/i)?.[2] || '';
  const resumen = limpio(abs.replace(/<title>([\s\S]*?)<\/title>/gi, ' $1: ').replace(/:\s*:/g, ':'));
  const cuerpo = sinRuido.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || '';
  const apartados = apartadosJats(cuerpo);
  if (!apartados.length) return '';
  const montar = topes => [resumen && `Resumen: ${resumen}`, ...apartados.map((a, i) => `${a.titulo ? `## ${a.titulo}\n` : ''}${recorta(a.texto.trim(), topes[i])}`)].filter(Boolean).join('\n\n');
  let topes = apartados.map(a => LIMITE[a.categoria]);
  let texto = montar(topes);
  // si aún es largo, lo que sobra sale primero de la introducción, luego de lo demás y luego de los métodos
  const recortables = [];
  for (const cat of ['intro', 'otro', 'metodos']) {
    if (texto.length <= maximo) break;
    recortables.push(cat);
    topes = apartados.map((a, i) => (recortables.includes(a.categoria) ? Math.min(400, topes[i]) : topes[i]));
    texto = montar(topes);
  }
  // y si ni así cabe, se reparten el sitio los resultados y la discusión; las limitaciones y las conclusiones, enteras
  if (texto.length > maximo) {
    const flexibles = apartados.map((a, i) => (a.categoria === 'clave' && !a.protegido ? i : -1)).filter(i => i >= 0);
    const largo = flexibles.reduce((s, i) => s + apartados[i].texto.length, 0);
    const sobra = texto.length - maximo + 40 * flexibles.length;
    if (largo > 0) for (const i of flexibles) topes[i] = Math.max(MINIMO_CLAVE, Math.floor(apartados[i].texto.length * (1 - sobra / largo)));
    texto = montar(topes);
  }
  return recorta(texto, maximo - 4);
}

/**
 * Devuelve tc(articulo) → { texto, licencia, pmcid } o null. Solo artículos de PubMed («pubmed:PMID») en acceso abierto.
 * Lo encontrado se recuerda (cache { get, set }); el «no está en abierto», unos días (Europe PMC tarda en marcar los
 * artículos recién publicados); los fallos de red, no, pero tras uno se deja de preguntar unos minutos para que un
 * Europe PMC caído o lento no frene los boletines.
 */
export function crearTextoCompleto({ fetch = globalThis.fetch, cache = null, registro = console, maximo = 14000, ahora = Date.now, espera = 8000 } = {}) {
  const memoria = new Map(), enCurso = new Map();
  const almacen = cache || { get: k => memoria.get(k), set: (k, v) => memoria.set(k, v) };
  let pausaHasta = 0;
  const pedir = async url => {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json, application/xml' }, signal: AbortSignal.timeout(espera) });
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { http: r.status });
    return r.text();
  };
  const noHay = clave => { almacen.set(clave, { no: true, hasta: ahora() + CADUCA_NO }); return null; };
  async function buscar(pmid) {
    const clave = `tc2:${pmid}`, guardado = almacen.get(clave);
    if (guardado?.texto) return guardado;
    if (guardado?.no && guardado.hasta > ahora()) return null;
    if (ahora() < pausaHasta) return null;
    try {
      const d = JSON.parse(await pedir(`${API}/search?query=EXT_ID:${pmid}%20AND%20SRC:MED&resultType=core&format=json`));
      const a = (d.resultList?.result || []).find(x => String(x.pmid) === pmid);
      if (!a || a.isOpenAccess !== 'Y' || !/^PMC\d+$/.test(a.pmcid || '')) return noHay(clave);
      const texto = extraerJats(await pedir(`${API}/${a.pmcid}/fullTextXML`), { maximo });
      if (!texto) return noHay(clave);
      const r = { texto, licencia: a.license || 'acceso abierto', pmcid: a.pmcid };
      almacen.set(clave, r);
      return r;
    } catch (e) {
      // un 404 del texto es «no hay»; lo demás (red, tiempo, 5xx), una pausa antes de volver a preguntar
      if (e.http === 404) return noHay(clave);
      pausaHasta = ahora() + PAUSA_TRAS_FALLO;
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
