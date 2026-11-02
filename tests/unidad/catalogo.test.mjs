// Catálogo de fuentes del boletín: coherencia con datos.js y forma de cada entrada (sin red).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as datos from '../../server/datos.mjs';
import { FILTRO_PUBMED, FUENTES, ESPECIALIDADES, TEMAS } from '../../server/boletin/catalogo.mjs';

const CLASES = ['oficial', 'revista', 'prensa-sanitaria', 'divulgacion', 'medio'];
const FECHAS = /\[(dp|edat|pdat|mhda|crdt|lr|dcom)\]|\blast \d|\blast (day|week|month|year)/i;
const ids = (n, l) => { assert.ok(Array.isArray(l), `${n}: debe ser una lista`); for (const id of l) assert.ok(FUENTES[id], `${n}: fuente desconocida «${id}»`); };
// Sin «g» (con ella .test() guarda estado entre llamadas) y sin distinguir mayúsculas
const regexp = (n, re) => { assert.ok(re instanceof RegExp, `${n}: debe ser una RegExp`); assert.match(re.flags, /i/, `${n}: falta la marca i`); assert.doesNotMatch(re.flags, /[gy]/, `${n}: sin marcas g ni y`); };
const palabras = (n, e) => { if (e.fuentes.length) regexp(`${n} · palabras`, e.palabras); else assert.ok(!('palabras' in e) || e.palabras instanceof RegExp, `${n}: palabras`); };

test('FILTRO_PUBMED: resumen, idioma y sin tipos de publicación sin datos', () => {
  for (const t of ['hasabstract', 'english[la]', 'spanish[la]', 'comment[pt]', 'editorial[pt]', 'letter[pt]', 'news[pt]', 'published erratum[pt]', 'preprint[pt]', 'retracted publication[pt]', 'retraction notice[pt]']) assert.ok(FILTRO_PUBMED.includes(t), t);
  assert.doesNotMatch(FILTRO_PUBMED, FECHAS);
});

test('FUENTES: nombre, url https, idioma, clase, tipo y excluir', () => {
  assert.ok(Object.keys(FUENTES).length > 10);
  for (const [id, f] of Object.entries(FUENTES)) {
    assert.match(id, /^[a-z][a-z0-9_]*$/, `id «${id}»`);
    assert.ok(typeof f.nombre === 'string' && f.nombre.trim(), `${id}: nombre`);
    assert.ok(new URL(f.url).protocol === 'https:', `${id}: url https`);
    assert.ok(['es', 'en'].includes(f.idioma), `${id}: idioma`);
    assert.ok(CLASES.includes(f.clase), `${id}: clase «${f.clase}»`);
    assert.ok(typeof f.tipo === 'string' && f.tipo.trim(), `${id}: tipo`);
    if ('excluir' in f) regexp(`${id} · excluir`, f.excluir);
  }
});

test('ESPECIALIDADES: las 82 de datos.js, sin sobrantes, con consulta PubMed', () => {
  const nombres = [...datos.ESPECIALIDADES.keys()];
  assert.equal(nombres.length, 82);
  assert.deepEqual(Object.keys(ESPECIALIDADES).sort(), nombres.sort());
  for (const n of nombres) {
    const e = ESPECIALIDADES[n];
    assert.ok(typeof e.pubmed === 'string' && e.pubmed.trim(), `${n}: pubmed vacío`);
    assert.doesNotMatch(e.pubmed, FECHAS, `${n}: la consulta no lleva fechas`);
    ids(n, e.fuentes);
    if ('dedicadas' in e) ids(n, e.dedicadas); // revistas de la especialidad (opcional)
    palabras(n, e);
    for (const k of Object.keys(e)) assert.ok(['pubmed', 'fuentes', 'dedicadas', 'palabras'].includes(k), `${n}: clave desconocida «${k}»`);
  }
});

test('TEMAS: los 60 de datos.js, sin sobrantes, cada uno con alguna fuente', () => {
  const nombres = [...datos.TEMAS.keys()];
  assert.equal(nombres.length, 60);
  assert.deepEqual(Object.keys(TEMAS).sort(), nombres.sort());
  for (const n of nombres) {
    const t = TEMAS[n];
    assert.ok(t.pubmed === null || (typeof t.pubmed === 'string' && t.pubmed.trim()), `${n}: pubmed debe ser texto o null`);
    if (t.pubmed) assert.doesNotMatch(t.pubmed, FECHAS, `${n}: la consulta no lleva fechas`);
    ids(n, t.fuentes);
    ids(n, t.dedicadas);
    palabras(n, t);
    assert.ok(t.pubmed || t.fuentes.length || t.dedicadas.length, `${n}: sin ninguna fuente`);
    for (const k of Object.keys(t)) assert.ok(['pubmed', 'fuentes', 'dedicadas', 'palabras'].includes(k), `${n}: clave desconocida «${k}»`);
  }
});

test('Las consultas PubMed tienen paréntesis y comillas equilibrados', () => {
  const qs = [...Object.entries(ESPECIALIDADES), ...Object.entries(TEMAS)].filter(([, e]) => e.pubmed);
  for (const [n, { pubmed: q }] of qs) {
    let d = 0;
    for (const c of q.replace(/"[^"]*"/g, '')) { d += c === '(' ? 1 : c === ')' ? -1 : 0; assert.ok(d >= 0, `${n}: «)» de más`); }
    assert.equal(d, 0, `${n}: paréntesis sin cerrar`);
    assert.equal((q.match(/"/g) || []).length % 2, 0, `${n}: comillas sin cerrar`);
  }
});
