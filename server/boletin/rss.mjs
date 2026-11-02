// Fuentes RSS y Atom (organismos, revistas, prensa sanitaria, divulgación y medios de referencia).
import { textoPlano, entidades, fechaISO, huella, etiqueta, etiquetas } from './texto.mjs';

export { textoPlano };
const CACHE_MS = 30 * 60 * 1000, CACHE_FALLO_MS = 5 * 60 * 1000, MAX_TEXTO = 6000;
const UA = 'Mozilla/5.0 (compatible; Nuberu/1.0; boletín para profesionales sanitarios)';
const cache = new Map(), enVuelo = new Map();

/** Elementos de un RSS 2.0 o Atom, ya en texto plano y con la información de la fuente. */
export function analizarFeed(xml, fuente) {
  const atom = /<feed[\s>]/.test(xml) && !/<rss[\s>]/.test(xml);
  const bloques = xml.match(atom ? /<entry[\s>][\s\S]*?<\/entry>/g : /<item[\s>][\s\S]*?<\/item>/g) || [];
  return bloques.map(b => {
    let url;
    if (atom) {
      const links = [...b.matchAll(/<link\b([^>]*?)\/?>/g)].map(m => m[1]);
      url = (links.find(l => /rel="alternate"/.test(l)) || links.find(l => !/rel=/.test(l)) || '').match(/href="([^"]+)"/)?.[1];
    } else url = textoPlano(etiqueta(b, 'link')) || textoPlano(etiqueta(b, 'guid'));
    url = url && entidades(url).trim();
    // el texto más completo disponible: contenido íntegro (WordPress, Atom) o la entradilla
    const textos = [etiqueta(b, 'content:encoded'), etiqueta(b, 'content'), etiqueta(b, 'description'), etiqueta(b, 'summary')].map(textoPlano);
    const resumen = textos.reduce((a, t) => (t.length > a.length ? t : a), '').slice(0, MAX_TEXTO);
    const categorias = atom ? [...b.matchAll(/<category[^>]*term="([^"]+)"/g)].map(m => entidades(m[1])) : etiquetas(b, 'category').map(textoPlano);
    const fecha = fechaISO(textoPlano(etiqueta(b, 'pubDate') || etiqueta(b, 'dc:date') || etiqueta(b, 'published') || etiqueta(b, 'updated')));
    return {
      id: `${fuente.id}:${huella(url)}`, url, titulo: textoPlano(etiqueta(b, 'title')), resumen, fecha, categorias,
      fuente: fuente.nombre, fuenteId: fuente.id, tipo: fuente.tipo, clase: fuente.clase, idioma: fuente.idioma,
    };
  }).filter(it => it.titulo && /^https?:\/\//.test(it.url || '') && !(fuente.excluir && fuente.excluir.test(`${it.titulo} ${it.categorias.join(' ')}`)));
}

/** Lee una fuente (con caché de 30 minutos). Si falla, devuelve [] y el boletín sigue con las demás. */
export async function leerFeed(fuente, { fetch = globalThis.fetch, silencioso = false } = {}) {
  const clave = `${fuente.id} ${fuente.url}`, c = cache.get(clave);
  if (c && Date.now() - c.t < (c.items.length ? CACHE_MS : CACHE_FALLO_MS)) return c.items;
  if (enVuelo.has(clave)) return enVuelo.get(clave);
  const p = descargar(fuente, clave, { fetch, silencioso }).finally(() => enVuelo.delete(clave));
  enVuelo.set(clave, p);
  return p;
}

async function descargar(fuente, clave, { fetch, silencioso }) {
  let items = [];
  try {
    const r = await fetch(fuente.url, { headers: { 'user-agent': UA, accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5' }, signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    const cs = (r.headers.get('content-type') || '').match(/charset=["']?([\w-]+)/i)?.[1] || buf.subarray(0, 200).toString('latin1').match(/encoding=["']([\w-]+)/i)?.[1] || 'utf-8';
    let xml;
    try { xml = new TextDecoder(cs.toLowerCase()).decode(buf); } catch { xml = buf.toString('utf8'); }
    items = analizarFeed(xml, fuente);
  } catch (e) {
    if (!silencioso) console.warn(`Fuente no disponible (${fuente.nombre}): ${e.message}`);
  }
  cache.set(clave, { t: Date.now(), items });
  return items;
}
