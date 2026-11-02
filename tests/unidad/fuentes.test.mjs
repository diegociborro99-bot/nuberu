// Clientes de fuentes: PubMed (E-utilities) y RSS/Atom. Sin red: muestras reales en tests/fixtures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizarPubmed, tipoPorPublicacion, buscarPubmed } from '../../server/boletin/pubmed.mjs';
import { analizarFeed, leerFeed, textoPlano } from '../../server/boletin/rss.mjs';
import { fechaISO } from '../../server/boletin/texto.mjs';

const fx = n => readFileSync(new URL(`../fixtures/${n}`, import.meta.url), 'utf8');

test('PubMed: extrae id, título, resumen completo, revista, fecha, tipo y enlaces', () => {
  const arts = analizarPubmed(fx('pubmed-efetch.xml'));
  assert.equal(arts.length, 4);
  for (const a of arts) {
    assert.match(a.pmid, /^\d+$/);
    assert.equal(a.id, `pubmed:${a.pmid}`);
    assert.equal(a.url, `https://pubmed.ncbi.nlm.nih.gov/${a.pmid}/`);
    assert.ok(a.titulo.length > 10, 'título');
    assert.ok(a.resumen.length > 100, 'resumen');
    assert.doesNotMatch(a.titulo + a.resumen, /<\/?[a-z]+>/i, 'sin etiquetas XML');
    assert.ok(a.revista, 'revista');
    assert.match(a.fecha, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(a.idioma, 'en');
    assert.equal(a.clase, 'revista');
  }
  const guia = arts.find(a => a.tipos.includes('Practice Guideline'));
  assert.equal(guia.tipo, 'Guía clínica');
  // los resúmenes estructurados conservan sus apartados
  assert.ok(arts.some(a => /BACKGROUND: .+ METHODS: /s.test(a.resumen)));
});

test('PubMed: tipo de publicación a etiqueta en español', () => {
  assert.equal(tipoPorPublicacion(['Journal Article', 'Practice Guideline']), 'Guía clínica');
  assert.equal(tipoPorPublicacion(['Journal Article', 'Systematic Review']), 'Revisión');
  assert.equal(tipoPorPublicacion(['Meta-Analysis']), 'Revisión');
  assert.equal(tipoPorPublicacion(['Randomized Controlled Trial']), 'Ensayo');
  assert.equal(tipoPorPublicacion(['Journal Article', 'Review']), 'Revisión');
  assert.equal(tipoPorPublicacion(['Journal Article']), 'Estudio');
});

test('PubMed: amplía la ventana si hay pocos resultados y une sin duplicados', async () => {
  const llamadas = [];
  const fetch = async url => {
    const u = new URL(url); llamadas.push(u);
    if (u.pathname.endsWith('esearch.fcgi')) {
      const dias = +u.searchParams.get('reldate');
      const ids = dias === 7 ? ['42959843'] : ['42959843', '42947076', '42943500', '42963217'];
      return new Response(JSON.stringify({ esearchresult: { idlist: ids } }));
    }
    return new Response(fx('pubmed-efetch.xml'));
  };
  const arts = await buscarPubmed('urinary catheter[tiab]', { filtro: 'hasabstract', minimo: 3, fetch, intervalo: 0 });
  assert.equal(arts.length, 4);
  const busquedas = llamadas.filter(u => u.pathname.endsWith('esearch.fcgi'));
  assert.deepEqual([...new Set(busquedas.map(u => u.searchParams.get('reldate')))], ['7', '30']);
  assert.ok(busquedas.every(u => u.searchParams.get('term').startsWith('(urinary catheter[tiab]) AND hasabstract')));
  assert.ok(busquedas.every(u => u.searchParams.get('datetype') === 'edat' && u.searchParams.get('tool') === 'nuberu'));
  assert.equal(llamadas.filter(u => u.pathname.endsWith('efetch.fcgi')).length, 1, 'un solo efetch');
});

test('PubMed: si NCBI responde 429 (demasiadas peticiones), espera y reintenta', async () => {
  let n = 0;
  const fetch = async url => {
    if (url.includes('esearch.fcgi')) return ++n === 1 ? new Response('', { status: 429 }) : new Response(JSON.stringify({ esearchresult: { idlist: ['42959843'] } }));
    return new Response(fx('pubmed-efetch.xml'));
  };
  const arts = await buscarPubmed('reintento[tiab]', { filtro: 'hasabstract', minimo: 1, fetch, intervalo: 0, espera429: 1 });
  assert.ok(arts.length >= 1);
  assert.ok(n >= 2, 'reintentó la búsqueda');
});

test('PubMed: un fallo de red devuelve lista vacía, no rompe el boletín', async () => {
  const fetch = async () => { throw new Error('ECONNRESET'); };
  assert.deepEqual(await buscarPubmed('x', { filtro: 'hasabstract', fetch, intervalo: 0, silencioso: true }), []);
});

const AEMPS = { id: 'aemps', nombre: 'AEMPS', idioma: 'es', clase: 'oficial', tipo: 'Alerta', excluir: /veterinari/i };

test('RSS: lee elementos con texto completo, fecha, categorías y excluye lo no humano', () => {
  const its = analizarFeed(fx('rss-aemps.xml'), AEMPS);
  assert.equal(its.length, 3, 'la nota de veterinarios queda fuera');
  for (const it of its) {
    assert.match(it.id, /^aemps:[a-z0-9]+$/);
    assert.match(it.url, /^https:\/\/www\.aemps\.gob\.es\//);
    assert.match(it.fecha, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(it.fuente, 'AEMPS'); assert.equal(it.tipo, 'Alerta'); assert.equal(it.clase, 'oficial'); assert.equal(it.idioma, 'es');
    assert.ok(it.resumen.length > 40);
    assert.doesNotMatch(it.titulo + it.resumen, /<!\[CDATA|<\/?[a-z]+[^>]*>|&[a-z]+;|&#\d+;/i);
  }
  assert.ok(its.some(it => it.categorias.includes('Productos Sanitarios')));
});

test('Atom: lee entradas con enlace alternativo y fecha', () => {
  const its = analizarFeed(fx('atom-conversation.xml'), { id: 'conversation', nombre: 'The Conversation', idioma: 'es', clase: 'divulgacion', tipo: 'Divulgación' });
  assert.equal(its.length, 3);
  for (const it of its) {
    assert.match(it.url, /^https:\/\/theconversation\.com\/[a-z0-9-]+-\d+$/);
    assert.match(it.fecha, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(it.titulo && it.resumen.length > 40);
  }
});

test('RSS de El País (MRSS) con descripción', () => {
  const its = analizarFeed(fx('rss-elpais.xml'), { id: 'elcomidista', nombre: 'El Comidista (El País)', idioma: 'es', clase: 'medio', tipo: 'Receta' });
  assert.equal(its.length, 3);
  assert.ok(its.every(it => it.url.startsWith('https://elpais.com/') && it.resumen.length > 20));
});

test('texto plano: entidades, CDATA y etiquetas', () => {
  assert.equal(textoPlano('<![CDATA[<p>Hola&nbsp;&amp; adi&oacute;s &#8220;ya&#8221; &#x2014; <b>fin</b></p>]]>'), 'Hola & adiós “ya” — fin');
});

test('leerFeed: decodifica ISO-8859-1 (BOE) y guarda en caché', async () => {
  const xml = '<?xml version="1.0" encoding="ISO-8859-1"?><rss><channel><item><title>Orden de Sanidad sobre enfermería</title><link>https://www.boe.es/x</link><description>Convocatoria</description><pubDate>Mon, 02 Nov 2026 00:00:00 +0100</pubDate></item></channel></rss>';
  let n = 0;
  const fetch = async () => { n++; return new Response(Buffer.from(xml, 'latin1'), { headers: { 'content-type': 'text/xml; charset=ISO-8859-1' } }); };
  const f = { id: 'boe_prueba', nombre: 'BOE', url: 'https://www.boe.es/rss', idioma: 'es', clase: 'oficial', tipo: 'Normativa' };
  const a = await leerFeed(f, { fetch }); const b = await leerFeed(f, { fetch });
  assert.equal(a[0].titulo, 'Orden de Sanidad sobre enfermería');
  assert.equal(n, 1, 'la segunda lectura sale de la caché');
  assert.deepEqual(a, b);
});

test('leerFeed: una fuente caída devuelve lista vacía', async () => {
  const fetch = async () => new Response('no', { status: 503 });
  assert.deepEqual(await leerFeed({ id: 'caida', nombre: 'X', url: 'https://x.invalid/feed', idioma: 'es', clase: 'medio', tipo: 'Noticia' }, { fetch, silencioso: true }), []);
});

test('PubMed: consultas idénticas a la vez comparten una sola búsqueda (público escaneando el QR)', async () => {
  let esearch = 0;
  const fetch = async url => {
    if (url.includes('esearch.fcgi')) { esearch++; await new Promise(r => setTimeout(r, 30)); return new Response(JSON.stringify({ esearchresult: { idlist: ['42959843', '42947076', '42943500', '42963217', '1', '2', '3', '4'] } })); }
    return new Response(fx('pubmed-efetch.xml'));
  };
  const r = await Promise.all(Array.from({ length: 5 }, () => buscarPubmed('simultanea[tiab]', { filtro: 'hasabstract', minimo: 3, fetch, intervalo: 0 })));
  assert.ok(r.every(x => x.length === 4));
  assert.equal(esearch, 2, 'una búsqueda (prioritaria + general), no cinco');
});

test('leerFeed: lecturas simultáneas de la misma fuente comparten una sola descarga', async () => {
  let n = 0;
  const fetch = async () => { n++; await new Promise(r => setTimeout(r, 30)); return new Response(fx('rss-elpais.xml')); };
  const f = { id: 'simultanea', nombre: 'El País', url: 'https://x/simultanea', idioma: 'es', clase: 'medio', tipo: 'Noticia' };
  const r = await Promise.all(Array.from({ length: 5 }, () => leerFeed(f, { fetch })));
  assert.ok(r.every(x => x.length === 3));
  assert.equal(n, 1);
});

test('fechas: los formatos de las fuentes, con la fecha tal como la escribe la fuente', () => {
  assert.equal(fechaISO('Mon, 02 Nov 2026 00:00:00 +0100'), '2026-11-02', 'RFC 822 sin desfase por zona horaria');
  assert.equal(fechaISO('2026-10-20T00:45:38-07:00'), '2026-10-20', 'ISO sin desfase');
  assert.equal(fechaISO('Thu, 22 Oct 2026 12:58:19 EDT'), '2026-10-22');
  assert.equal(fechaISO('30 octubre 2026 00:00:00 +0200'), '2026-10-30', 'Revista Española de Cardiología');
  assert.equal(fechaISO('Lunes, 2 de noviembre de 2026'), '2026-11-02');
  assert.equal(fechaISO('02-11-2026 22:10'), '2026-11-02', 'RTPA: día-mes-año');
  assert.equal(fechaISO('25/12/2026'), '2026-12-25');
  assert.equal(fechaISO('2026-11'), '2026-11-01', 'The Lancet: año-mes');
  assert.equal(fechaISO('31-02-2026'), null, 'fecha imposible');
  assert.equal(fechaISO('no es una fecha'), null);
});

test('RTPA: noticias con fecha día-mes-año', () => {
  const xml = '<rss><channel><item><title><![CDATA[El HUCA estrena un quirófano]]></title><link>https://www.rtpa.es/noticias-asturias:1.html</link><description><![CDATA[Asturias]]></description><pubDate>02-11-2026 22:10</pubDate></item></channel></rss>';
  const [it] = analizarFeed(xml, { id: 'rtpa', nombre: 'RTPA', idioma: 'es', clase: 'medio', tipo: 'Noticia' });
  assert.equal(it.fecha, '2026-11-02');
});
