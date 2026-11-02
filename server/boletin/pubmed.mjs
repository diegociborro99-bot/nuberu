// PubMed (NCBI E-utilities): búsqueda por especialidad o tema en una ventana de días que se amplía
// si hay pocos resultados, priorizando guías, revisiones sistemáticas y ensayos.
import { textoPlano, etiqueta, etiquetas } from './texto.mjs';

const BASE = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
const PRIORIDAD = '(practice guideline[pt] OR guideline[pt] OR systematic review[pt] OR meta-analysis[pt] OR randomized controlled trial[pt])';
// NCBI admite 3 peticiones por segundo sin clave y 10 con clave
const INTERVALO = process.env.NCBI_API_KEY ? 110 : 350;
const CACHE_MS = 60 * 60 * 1000;
const cache = new Map(), enVuelo = new Map();

const MESES = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function fechaDe(bloque) {
  const y = +etiqueta(bloque, 'Year'); if (!y) return null;
  const mt = etiqueta(bloque, 'Month'), m = +mt || MESES[mt.slice(0, 3).toLowerCase()] || 1, d = +etiqueta(bloque, 'Day') || 1;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function tipoPorPublicacion(tipos) {
  const t = new Set(tipos);
  if (t.has('Practice Guideline') || t.has('Guideline') || t.has('Consensus Development Conference')) return 'Guía clínica';
  if (t.has('Systematic Review') || t.has('Meta-Analysis')) return 'Revisión';
  if ([...t].some(x => /^(Randomized Controlled Trial|Clinical Trial)/.test(x))) return 'Ensayo';
  if (t.has('Review')) return 'Revisión';
  if (t.has('Case Reports')) return 'Caso clínico';
  return 'Estudio';
}

/** Artículos de una respuesta efetch (XML de PubMed). */
export function analizarPubmed(xml) {
  return (xml.match(/<PubmedArticle>[\s\S]*?<\/PubmedArticle>/g) || []).map(a => {
    const pmid = a.match(/<PMID[^>]*>(\d+)<\/PMID>/)?.[1];
    const partes = [...a.matchAll(/<AbstractText([^>]*)>([\s\S]*?)<\/AbstractText>/g)].map(([, at, tx]) => {
      const label = at.match(/Label="([^"]+)"/)?.[1];
      return (label ? `${label}: ` : '') + textoPlano(tx);
    });
    const tipos = etiquetas(etiqueta(a, 'PublicationTypeList'), 'PublicationType').map(textoPlano);
    const entrez = a.match(/<PubMedPubDate PubStatus="entrez">([\s\S]*?)<\/PubMedPubDate>/)?.[1];
    const fecha = fechaDe(etiqueta(a, 'ArticleDate')) || (entrez && fechaDe(entrez)) || fechaDe(etiqueta(a, 'PubDate'));
    const revista = textoPlano(etiqueta(etiqueta(a, 'Journal'), 'Title'));
    return {
      id: `pubmed:${pmid}`, pmid, url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      doi: a.match(/<ArticleId IdType="doi">([^<]+)<\/ArticleId>/)?.[1] || null,
      titulo: textoPlano(etiqueta(a, 'ArticleTitle')), resumen: partes.join(' '),
      revista, fuente: revista ? `PubMed · ${revista}` : 'PubMed', fuenteId: 'pubmed',
      fecha, tipos, tipo: tipoPorPublicacion(tipos), clase: 'revista',
      idioma: /<Language>spa<\/Language>/.test(a) ? 'es' : 'en',
    };
  }).filter(a => a.pmid && a.titulo && a.resumen);
}

let ultimo = 0;
async function turno(intervalo) {
  const ahora = Date.now(), espera = ultimo + intervalo - ahora;
  ultimo = Math.max(ahora, ultimo + intervalo);
  if (espera > 0) await new Promise(r => setTimeout(r, espera));
}

function parametros(extra) {
  const p = new URLSearchParams({ db: 'pubmed', tool: 'nuberu', ...extra });
  if (process.env.NCBI_API_KEY) p.set('api_key', process.env.NCBI_API_KEY);
  if (process.env.NCBI_EMAIL) p.set('email', process.env.NCBI_EMAIL);
  return p;
}

// 429 (límite de NCBI, p. ej. con varias generaciones a la vez) y 5xx: hasta 3 reintentos con espera creciente
async function pedir(fetch, ruta, extra, intervalo, espera429) {
  for (let intento = 0; ; intento++) {
    await turno(intervalo);
    const r = await fetch(`${BASE}${ruta}?${parametros(extra)}`, { signal: AbortSignal.timeout(20_000) });
    if (r.ok) return r;
    if (intento >= 3 || (r.status !== 429 && r.status < 500)) throw new Error(`PubMed ${ruta}: HTTP ${r.status}`);
    await new Promise(res => setTimeout(res, espera429 * 2 ** intento));
  }
}

/**
 * Artículos recientes para una consulta. `filtro` es el filtro común del catálogo (resumen, idioma, tipos excluidos).
 * La ventana empieza en 7 días y se amplía (30, 90) hasta reunir `minimo` artículos.
 * Si PubMed falla, devuelve [] para que el boletín se genere con el resto de fuentes.
 */
export async function buscarPubmed(q, { filtro, dias = [7, 30, 90], minimo = 5, max = 20, fetch = globalThis.fetch, intervalo = INTERVALO, espera429 = 1000, silencioso = false } = {}) {
  const clave = JSON.stringify([q, filtro, dias, minimo, max]);
  const c = cache.get(clave);
  if (c && Date.now() - c.t < CACHE_MS) return c.arts;
  // consultas idénticas a la vez (mucha gente con la misma especialidad) comparten la misma búsqueda
  if (enVuelo.has(clave)) return enVuelo.get(clave);
  const p = buscar(q, clave, { filtro, dias, minimo, max, fetch, intervalo, espera429, silencioso }).finally(() => enVuelo.delete(clave));
  enVuelo.set(clave, p);
  return p;
}

async function buscar(q, clave, { filtro, dias, minimo, max, fetch, intervalo, espera429, silencioso }) {
  try {
    const termino = `(${q}) AND ${filtro}`;
    const buscar = async (term, d, n) => (await (await pedir(fetch, 'esearch.fcgi', { retmode: 'json', sort: 'relevance', retmax: n, datetype: 'edat', reldate: d, term }, intervalo, espera429)).json()).esearchresult?.idlist || [];
    let ids = [];
    for (const d of dias) {
      const prioritarios = await buscar(`${termino} AND ${PRIORIDAD}`, d, Math.ceil(max / 2));
      const generales = await buscar(termino, d, max);
      ids = [...new Set([...prioritarios, ...generales])].slice(0, max);
      if (ids.length >= minimo) break;
    }
    if (!ids.length) return [];
    const xml = await (await pedir(fetch, 'efetch.fcgi', { retmode: 'xml', id: ids.join(',') }, intervalo, espera429)).text();
    const orden = new Map(ids.map((id, i) => [id, i]));
    const arts = analizarPubmed(xml).sort((a, b) => (orden.get(a.pmid) ?? 99) - (orden.get(b.pmid) ?? 99));
    cache.set(clave, { t: Date.now(), arts });
    return arts;
  } catch (e) {
    if (!silencioso) console.warn(`PubMed no disponible (${q.slice(0, 40)}…): ${e.message}`);
    return [];
  }
}
