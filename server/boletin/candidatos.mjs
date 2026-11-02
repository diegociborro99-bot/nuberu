// Reúne los candidatos de cada grupo (especialidad y cada tema) a partir del catálogo de fuentes:
// PubMed, fuentes dedicadas al tema y fuentes generales filtradas por palabras clave.
const VENTANAS = [14, 45];                       // días; se amplía si hay pocos
const MINIMO = { especialidad: 8, tema: 3 };
const MAX = { especialidad: { pubmed: 16, rss: 8 }, tema: { pubmed: 5, rss: 6 } };

function recientes(items, dias, hoy) {
  const limite = new Date(+hoy - dias * 864e5).toISOString().slice(0, 10);
  return items.filter(it => !it.fecha || it.fecha >= limite);
}
// alterna fuentes para que un solo medio no acapare el grupo
function intercalar(listas) {
  const out = [];
  for (let i = 0; listas.some(l => i < l.length); i++) for (const l of listas) if (i < l.length) out.push(l[i]);
  return out;
}

async function grupo(def, tipo, { catalogo, buscarPubmed, leerFeed, hoy }) {
  const max = MAX[tipo], minimo = MINIMO[tipo];
  const palabras = def.palabras && new RegExp(def.palabras.source, def.palabras.flags.replace('g', '')); // sin estado entre llamadas
  const fuente = id => { const f = catalogo.FUENTES[id]; if (!f) throw new Error(`Fuente desconocida en el catálogo: ${id}`); return { id, ...f }; };
  const [pubmed, dedicadas, filtradas] = await Promise.all([
    def.pubmed ? buscarPubmed(def.pubmed, { filtro: catalogo.FILTRO_PUBMED, minimo: tipo === 'especialidad' ? 8 : 3, max: max.pubmed }) : [],
    Promise.all((def.dedicadas || []).map(id => leerFeed(fuente(id)))),
    // sin palabras clave no se puede filtrar una fuente general: se omite
    Promise.all((palabras ? def.fuentes || [] : []).map(async id => (await leerFeed(fuente(id))).filter(it => palabras.test(`${it.titulo} ${it.resumen.slice(0, 600)} ${it.categorias.join(' ')}`)))),
  ]);
  let rss = [];
  for (const dias of VENTANAS) {
    rss = intercalar([...dedicadas, ...filtradas].map(l => recientes(l, dias, hoy)));
    if (pubmed.length + rss.length >= minimo) break;
  }
  return intercalar([pubmed.slice(0, max.pubmed), rss.slice(0, max.rss)]);
}

/** { especialidad: [...], temas: { tema: [...] } } sin artículos repetidos entre grupos. */
export async function reunirCandidatos({ especialidad, temas }, deps) {
  const { catalogo } = deps, hoy = deps.hoy || new Date();
  const defEsp = catalogo.ESPECIALIDADES[especialidad];
  if (!defEsp) throw new Error(`Especialidad sin fuentes en el catálogo: ${especialidad}`);
  const [esp, ...porTema] = await Promise.all([
    grupo(defEsp, 'especialidad', { ...deps, hoy }),
    ...temas.map(t => { const d = catalogo.TEMAS[t]; if (!d) throw new Error(`Tema sin fuentes en el catálogo: ${t}`); return grupo(d, 'tema', { ...deps, hoy }); }),
  ]);
  // sin repetir artículo ni noticia (la misma puede llegar por PubMed y por el RSS de la revista)
  const vistos = new Set(), titulos = new Set();
  const titulo = a => a.titulo.normalize('NFD').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase().slice(0, 90);
  const unicos = l => l.filter(a => !vistos.has(a.id) && !titulos.has(titulo(a)) && vistos.add(a.id) && titulos.add(titulo(a)));
  return { especialidad: unicos(esp), temas: Object.fromEntries(temas.map((t, i) => [t, unicos(porTema[i])])) };
}
