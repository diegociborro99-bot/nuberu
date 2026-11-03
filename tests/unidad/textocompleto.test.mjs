// Texto completo en abierto (Europe PMC): para los resúmenes Tormenta de artículos de PubMed que estén en acceso
// abierto, la IA lee el texto completo (lo esencial y recortado) en vez de solo el abstract.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearTextoCompleto, extraerJats } from '../../server/boletin/textocompleto.mjs';

const fx = n => readFileSync(new URL(`../fixtures/${n}`, import.meta.url), 'utf8');
const BUSQUEDA = fx('europepmc-busqueda.json'), XML = fx('europepmc-texto.xml');
const art = id => ({ id, titulo: 't', resumen: 'abstract corto', fuente: 'PubMed · Revista', tipo: 'Ensayo', clase: 'revista' });
const mudo = { warn() {} };

test('JATS: abstract y secciones por orden, sin referencias, tablas ni figuras, y con los resultados enteros', () => {
  const t = extraerJats(XML, { maximo: 14000 });
  assert.match(t, /^Resumen: Objective: To compare two dressings/);
  assert.match(t, /95% CI 0\.21–0\.83/, 'entidades decodificadas');
  assert.match(t, /## Introduction[\s\S]*## Materials and methods[\s\S]*## Results[\s\S]*## Discussion[\s\S]*## Conclusions/);
  assert.match(t, /9 of 218 patients \(4\.1%\)/);
  assert.match(t, /Limitations include the open-label design/);
  for (const x of ['REFERENCIA-NO-DEBE-SALIR', 'TABLA-NO-DEBE-SALIR', 'FIGURA-NO-DEBE-SALIR', '<', 'rid=']) assert.ok(!t.includes(x), x);
  assert.doesNotMatch(t, /hospitals 1\./, 'sin números de cita');
});

test('JATS: <fig-count/> (en <counts>, como en los artículos reales) no es una figura ni se come el texto', () => {
  assert.match(XML, /<fig-count /);
  assert.ok(extraerJats(XML).length > 600);
});

test('JATS: si es largo, se recorta primero la introducción; si no basta, también los métodos; nunca los resultados', () => {
  const largo = XML.replace('INTRO-RELLENO', 'intro '.repeat(800)).replace('METODOS-RELLENO', 'metodo '.repeat(1500));
  const entero = extraerJats(largo, { maximo: 1e9 });
  const cuenta = (t, w) => (t.match(new RegExp(`${w} `, 'g')) || []).length;
  // poco largo: basta con la introducción
  const t1 = extraerJats(largo, { maximo: entero.length - 300 });
  assert.ok(t1.length <= entero.length - 300, `${t1.length}`);
  assert.ok(cuenta(t1, 'intro') < cuenta(entero, 'intro'), 'introducción recortada');
  assert.equal(cuenta(t1, 'metodo'), cuenta(entero, 'metodo'), 'los métodos, aún enteros');
  // muy largo: introducción y métodos
  const t2 = extraerJats(largo, { maximo: 2500 });
  assert.ok(t2.length <= 2500, `${t2.length}`);
  assert.ok(cuenta(t2, 'metodo') < 80, 'métodos recortados');
  assert.match(t2, /Phlebitis occurred in 9 of 218/, 'los resultados no se pierden');
  assert.match(t2, /The new dressing reduced phlebitis/, 'ni las conclusiones');
});

test('JATS: los apartados siguen la anidación de <sec>; las limitaciones y las conclusiones nunca se pierden', () => {
  const xml = `<article><body><sec><title>Results</title><sec><title>Participants</title><p>${'datos '.repeat(1500)}</p></sec>
    <sec><title>Main effect</title><p>EFECTO</p></sec></sec><sec><title>Discussion</title><p>${'discute '.repeat(1200)}</p>
    <sec><title>Limitations</title><p>LIMITES del estudio.</p></sec></sec><sec><title>Conclusions</title><p>CONCLUYE que sí.</p></sec></body></article>`;
  const entero = extraerJats(xml, { maximo: 1e9 });
  assert.match(entero, /## Results\n### Participants[\s\S]*### Main effect\nEFECTO/, 'los subapartados de resultados son resultados');
  assert.doesNotMatch(entero, /^## Participants/m, 'no es un apartado aparte');
  const t = extraerJats(xml, { maximo: 5000 });
  assert.ok(t.length <= 5000, `${t.length}`);
  assert.match(t, /## Results/); assert.match(t, /## Discussion/);
  assert.match(t, /## Limitations\nLIMITES del estudio\./, 'limitaciones enteras');
  assert.match(t, /## Conclusions\nCONCLUYE que sí\./, 'conclusiones enteras');
});

test('texto completo: solo para PubMed en acceso abierto; licencia y caché por artículo', async () => {
  const pedidas = [];
  const fetch = async url => { pedidas.push(url); return new Response(url.includes('/search?') ? BUSQUEDA : XML, { status: 200 }); };
  const cache = new Map();
  const tc = crearTextoCompleto({ fetch, cache: { get: k => cache.get(k), set: (k, v) => cache.set(k, v) }, registro: mudo });
  const r = await tc(art('pubmed:36000001'));
  assert.equal(r.pmcid, 'PMC9000001'); assert.equal(r.licencia, 'cc by');
  assert.match(r.texto, /## Results/);
  assert.match(pedidas[0], /europepmc\/webservices\/rest\/search\?query=EXT_ID:36000001%20AND%20SRC:MED/);
  assert.match(pedidas[1], /rest\/PMC9000001\/fullTextXML$/);
  await tc(art('pubmed:36000001'));
  assert.equal(pedidas.length, 2, 'de la caché');
  assert.equal(await tc(art('rss:aemps:1')), null, 'solo artículos de PubMed');
  assert.equal(pedidas.length, 2);
});

test('texto completo: sin acceso abierto, sin texto o con la red caída, nada (se usa el abstract); el «no» también se recuerda', async () => {
  const cerrado = BUSQUEDA.replace('"isOpenAccess":"Y"', '"isOpenAccess":"N"');
  let n = 0;
  const memoria = new Map(), cache = { get: k => memoria.get(k), set: (k, v) => memoria.set(k, v) };
  const tc = crearTextoCompleto({ fetch: async () => { n++; return new Response(cerrado); }, cache, registro: mudo });
  assert.equal(await tc(art('pubmed:1')), null);
  assert.equal(await tc(art('pubmed:1')), null);
  assert.equal(n, 1, 'no se vuelve a preguntar');
  let caidas = 0;
  const caida = crearTextoCompleto({ fetch: async () => { caidas++; throw new Error('red'); }, registro: mudo });
  assert.equal(await caida(art('pubmed:2')), null);
  assert.equal(caidas, 1);
  const vacio = crearTextoCompleto({ fetch: async url => new Response(url.includes('/search?') ? BUSQUEDA : '<article><body></body></article>'), registro: mudo });
  assert.equal(await vacio(art('pubmed:3')), null, 'sin cuerpo no hay texto completo');
  const http = crearTextoCompleto({ fetch: async url => new Response(url.includes('/search?') ? BUSQUEDA : 'x', { status: url.includes('/search?') ? 200 : 404 }), registro: mudo });
  assert.equal(await http(art('pubmed:4')), null);
});

test('texto completo: el «no está en abierto» caduca a los pocos días (Europe PMC tarda en marcar lo recién publicado)', async () => {
  const cerrado = BUSQUEDA.replace('"isOpenAccess":"Y"', '"isOpenAccess":"N"');
  let n = 0, t = Date.parse('2026-11-09T07:00:00Z'), abierto = false;
  const memoria = new Map(), cache = { get: k => memoria.get(k), set: (k, v) => memoria.set(k, v) };
  const tc = crearTextoCompleto({ fetch: async url => { n++; return new Response(url.includes('/search?') ? (abierto ? BUSQUEDA : cerrado) : XML); }, cache, registro: mudo, ahora: () => t });
  assert.equal(await tc(art('pubmed:36000001')), null);
  t += 2 * 864e5; assert.equal(await tc(art('pubmed:36000001')), null); assert.equal(n, 1, 'a los dos días, aún de la caché');
  t += 2 * 864e5; abierto = true;
  const r = await tc(art('pubmed:36000001'));
  assert.equal(r?.pmcid, 'PMC9000001', 'a los cuatro días se vuelve a mirar y ya está en abierto');
});

test('texto completo: tras un fallo de red se deja de preguntar unos minutos (Europe PMC caído no frena los boletines)', async () => {
  let n = 0, t = 0, cae = true;
  const tc = crearTextoCompleto({ fetch: async url => { n++; if (cae) throw new Error('tiempo agotado'); return new Response(url.includes('/search?') ? BUSQUEDA : XML); }, registro: mudo, ahora: () => t });
  assert.equal(await tc(art('pubmed:36000001')), null); assert.equal(n, 1);
  t += 60e3; assert.equal(await tc(art('pubmed:36000002')), null); assert.equal(n, 1, 'en pausa: ni se pregunta');
  t += 5 * 60e3; cae = false;
  assert.equal((await tc(art('pubmed:36000001')))?.pmcid, 'PMC9000001', 'pasada la pausa, se vuelve a preguntar');
});
