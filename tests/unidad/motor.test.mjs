// Motor del boletín: reparto del 50 %, candidatos, IA (con cliente falso), validación y plan B.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularCupos } from '../../server/boletin/reparto.mjs';
import { reunirCandidatos } from '../../server/boletin/candidatos.mjs';
import { crearIA } from '../../server/boletin/ia.mjs';
import { generarBoletin, validarSeleccion } from '../../server/boletin/generar.mjs';

test('reparto: sin temas, las 10 noticias son de la especialidad', () => {
  assert.deepEqual(calcularCupos([]), { especialidad: 10, temas: {} });
});
test('reparto: con temas, 5 de la especialidad y 5 repartidas a partes iguales', () => {
  assert.deepEqual(calcularCupos(['Heridas y úlceras']), { especialidad: 5, temas: { 'Heridas y úlceras': 5 } });
  assert.deepEqual(calcularCupos(['A', 'B']), { especialidad: 5, temas: { A: 3, B: 2 } });
  assert.deepEqual(calcularCupos(['A', 'B', 'C', 'D', 'E']), { especialidad: 5, temas: { A: 1, B: 1, C: 1, D: 1, E: 1 } });
});

// ---------- fuentes falsas ----------
const hoy = new Date('2026-11-02T10:00:00Z');
const dia = n => new Date(+hoy - n * 864e5).toISOString().slice(0, 10);
const art = (id, extra = {}) => ({ id, url: `https://ejemplo.org/${id}`, titulo: `Título ${id}`, resumen: `Texto completo de ${id}. Segunda frase con datos. Tercera frase.`, fecha: dia(1), fuente: 'Fuente', fuenteId: 'f', tipo: 'Estudio', clase: 'revista', idioma: 'en', categorias: [], ...extra });
const CATALOGO = {
  FILTRO_PUBMED: 'hasabstract',
  FUENTES: { cocina: { id: 'cocina', nombre: 'El Comidista', url: 'https://x/cocina', idioma: 'es', clase: 'medio', tipo: 'Receta' },
    prensa: { id: 'prensa', nombre: 'Diario', url: 'https://x/prensa', idioma: 'es', clase: 'prensa-sanitaria', tipo: 'Noticia' } },
  ESPECIALIDADES: { Urología: { pubmed: 'urology[tiab]', fuentes: ['prensa'], palabras: /urolog/i } },
  TEMAS: {
    Cocina: { pubmed: null, fuentes: [], dedicadas: ['cocina'], palabras: null },
    'Heridas y úlceras': { pubmed: 'wound[tiab]', fuentes: ['prensa'], palabras: /herida|úlcera/i },
  },
};
const FEEDS = {
  cocina: [art('cocina:1', { tipo: 'Receta', clase: 'medio' }), art('cocina:2', { tipo: 'Receta', clase: 'medio' }), art('cocina:viejo', { fecha: dia(200) })],
  prensa: [art('prensa:uro', { titulo: 'Nuevo protocolo de urología' }), art('prensa:herida', { titulo: 'Heridas crónicas en casa' }), art('prensa:otro', { titulo: 'Otra cosa' })],
};
const PUBMED = { 'urology[tiab]': Array.from({ length: 12 }, (_, i) => art(`pubmed:${100 + i}`)), 'wound[tiab]': [art('pubmed:200'), art('pubmed:201'), art('pubmed:100')] };
const fuentes = {
  catalogo: CATALOGO, hoy,
  buscarPubmed: async (q, o) => { assert.equal(o.filtro, 'hasabstract'); return PUBMED[q] || []; },
  leerFeed: async f => FEEDS[f.id] || [],
};

test('candidatos: PubMed + fuentes filtradas por palabras + fuentes dedicadas, recientes y sin duplicados', async () => {
  const c = await reunirCandidatos({ especialidad: 'Urología', temas: ['Cocina', 'Heridas y úlceras'] }, fuentes);
  const ids = l => l.map(a => a.id);
  assert.ok(ids(c.especialidad).includes('prensa:uro'));
  assert.ok(!ids(c.especialidad).includes('prensa:otro'), 'filtrado por palabras');
  assert.deepEqual(ids(c.temas.Cocina), ['cocina:1', 'cocina:2'], 'dedicadas, sin lo antiguo');
  assert.ok(ids(c.temas['Heridas y úlceras']).includes('prensa:herida'));
  assert.ok(!ids(c.temas['Heridas y úlceras']).includes('pubmed:100'), 'lo que ya está en especialidad no se repite');
  const todos = [...c.especialidad, ...Object.values(c.temas).flat()].map(a => a.id);
  assert.equal(new Set(todos).size, todos.length);
});

test('candidatos: la misma noticia llegada por dos fuentes (PubMed y RSS de la revista) aparece una sola vez', async () => {
  const dup = { ...fuentes, buscarPubmed: async () => [art('pubmed:900', { titulo: 'Tranexamic acid after prostatectomy: a randomised trial' })],
    leerFeed: async f => (f.id === 'prensa' ? [art('prensa:900', { titulo: 'Tranexamic Acid after Prostatectomy — A Randomised Trial', categorias: ['urología'] })] : []) };
  const c = await reunirCandidatos({ especialidad: 'Urología', temas: [] }, dup);
  assert.deepEqual(c.especialidad.map(a => a.id), ['pubmed:900']);
});

test('candidatos: una fuente sin palabras clave en el catálogo no rompe el boletín', async () => {
  const cat = { ...CATALOGO, ESPECIALIDADES: { Urología: { pubmed: 'urology[tiab]', fuentes: ['prensa'] } } };
  const c = await reunirCandidatos({ especialidad: 'Urología', temas: [] }, { ...fuentes, catalogo: cat });
  assert.ok(c.especialidad.length >= 12);
});

// ---------- IA ----------
function clienteFalso(respuestas) {
  const llamadas = [];
  return { llamadas, beta: { messages: { parse: async p => { llamadas.push(p); const r = respuestas(p, llamadas.length); if (r instanceof Error) throw r; return r; } } } };
}
const ok = parsed_output => ({ stop_reason: 'end_turn', parsed_output, content: [] });

test('IA: sin clave no hay cliente (se usa el plan B)', () => {
  assert.equal(crearIA({ apiKey: '' }), null);
});

// (reparto entre modelos, escalado, caché de prompts, lote y coste: modelos.test.mjs)
test('IA: si todas las gamas rechazan o responden sin formato, es un error (lo recoge el plan B)', async () => {
  const ia0 = crearIA({ cliente: clienteFalso(() => new Error('Failed to parse structured output: Unexpected end of JSON input')), registro: { warn() {} } });
  await assert.rejects(ia0.resumir(art('pubmed:1'), 1), /formato/i);
  const ia1 = crearIA({ cliente: clienteFalso(() => ({ stop_reason: 'refusal', stop_details: { category: 'bio' }, parsed_output: null, content: [] })), registro: { warn() {} } });
  await assert.rejects(ia1.resumir(art('pubmed:1'), 1), /rechaz/i);
  const ia2 = crearIA({ cliente: clienteFalso(() => ({ stop_reason: 'end_turn', parsed_output: null, content: [] })), registro: { warn() {} } });
  await assert.rejects(ia2.resumir(art('pubmed:1'), 1), /formato/i);
});

// ---------- validación de la selección ----------
test('validarSeleccion: el código manda; ids ajenos fuera, cupos respetados y huecos rellenados', () => {
  const cand = { especialidad: [art('a'), art('b'), art('c')], temas: { T: [art('t1'), art('t2')] } };
  const cupos = { especialidad: 2, temas: { T: 2 } };
  const r = validarSeleccion({ seleccion: [{ id: 'c', grupo: 'especialidad' }, { id: 'inventado', grupo: 'especialidad' }, { id: 'c', grupo: 'especialidad' }, { id: 't2', grupo: 'T' }, { id: 'a', grupo: 'T' }],
    pregunta: { id: 'c', enunciado: '¿?', opciones: ['x', 'y', 'z'], correcta: 1, explicacion: 'porque' } }, cand, cupos);
  assert.deepEqual(r.seleccion.map(s => [s.art.id, s.grupo]), [['c', 'especialidad'], ['a', 'especialidad'], ['t2', 'T'], ['t1', 'T']]);
  assert.equal(r.pregunta.id, 'c');
  const malo = validarSeleccion({ seleccion: [], pregunta: { id: 'zzz', enunciado: '¿?', opciones: ['x'], correcta: 4, explicacion: '' } }, cand, cupos);
  assert.equal(malo.pregunta, null, 'pregunta inválida descartada');
});

test('validarSeleccion: si un tema no tiene candidatos, sus plazas pasan a la especialidad', () => {
  const cand = { especialidad: [art('a'), art('b'), art('c'), art('d')], temas: { Vacío: [] } };
  const r = validarSeleccion({ seleccion: [], pregunta: null }, cand, { especialidad: 2, temas: { Vacío: 2 } });
  assert.equal(r.seleccion.length, 4);
  assert.ok(r.seleccion.every(s => s.grupo === 'especialidad'));
});

// ---------- generación completa ----------
const SUS = { especialidad: 'Urología', prof: 'med', temas: ['Cocina', 'Heridas y úlceras'], nivel: 1 };
function iaFalsa({ fallaSeleccion = false, fallaResumen = false } = {}) {
  const ia = { modelo: 'falso', resumidos: [],
    seleccionar: async ({ candidatos, cupos }) => {
      if (fallaSeleccion) throw new Error('caída');
      const sel = [...candidatos.especialidad.slice(0, cupos.especialidad).map(a => ({ id: a.id, grupo: 'especialidad' })),
        ...Object.entries(cupos.temas).flatMap(([t, n]) => candidatos.temas[t].slice(0, n).map(a => ({ id: a.id, grupo: t })))];
      return { seleccion: sel, pregunta: { id: sel[0].id, enunciado: '¿Qué se estudió?', opciones: ['A', 'B', 'C'], correcta: 0, explicacion: 'Lo dice el texto.' } };
    },
    resumir: async (a, nivel) => { if (fallaResumen) throw new Error('caída'); ia.resumidos.push(`${a.id}:${nivel}`); return { titular: `Titular ${a.id}`, resumen: `Resumen ${a.id} nivel ${nivel}`, minutos: 2, suficiente: true }; },
  };
  return ia;
}
const cacheMem = () => { const m = new Map(); return { get: k => m.get(k), set: (k, v) => m.set(k, v), m }; };

test('generar: 10 noticias, 50 % especialidad, enlace a la fuente puesto por el código, pregunta y progreso', async () => {
  const fases = [];
  const b = await generarBoletin(SUS, { ia: iaFalsa(), fuentes, cache: cacheMem(), progreso: f => fases.push(f) });
  assert.equal(b.items.length, 10);
  assert.equal(b.items.filter(i => i.grupo === 'especialidad').length, 5);
  assert.equal(b.items.filter(i => i.grupo === 'Cocina').length, 2, 'Cocina solo tiene 2 recientes');
  assert.equal(b.items.filter(i => i.grupo === 'Heridas y úlceras').length, 3);
  for (const i of b.items) { assert.match(i.url, /^https:\/\/ejemplo\.org\//); assert.ok(i.titular && i.resumen && i.fuente && i.tipo && i.etiqueta); assert.equal(i.sinIA, false); }
  assert.equal(b.items[0].grupo, 'especialidad');
  assert.equal(b.items[2].grupo === 'especialidad', false, 'se intercalan especialidad y temas');
  assert.equal(b.modo, 'ia');
  assert.ok(b.pregunta && b.items.some(i => i.id === b.pregunta.id));
  assert.deepEqual([...new Set(fases)], ['buscando', 'eligiendo', 'resumiendo', 'listo']);
});

test('generar: cada resumen se genera una sola vez por artículo y nivel', async () => {
  const ia = iaFalsa(), cache = cacheMem();
  await generarBoletin(SUS, { ia, fuentes, cache });
  const n = ia.resumidos.length;
  await generarBoletin(SUS, { ia, fuentes, cache });
  assert.equal(ia.resumidos.length, n, 'segunda vez, todo de la caché');
  await generarBoletin({ ...SUS, nivel: 0 }, { ia, fuentes, cache });
  assert.equal(ia.resumidos.length, 2 * n, 'otro nivel, resúmenes nuevos');
});

test('plan B: sin IA, el boletín sale con los textos reales sin resumir', async () => {
  const b0 = await generarBoletin(SUS, { ia: null, fuentes, cache: cacheMem() });
  assert.equal(b0.items.length, 10);
  assert.equal(b0.modo, 'basico');
  assert.equal(b0.pregunta, null);
  assert.ok(b0.items.every(i => i.sinIA && i.titular && i.resumen.length > 10));
  // si solo falla la elección, el código elige y la IA sigue resumiendo
  const b1 = await generarBoletin(SUS, { ia: iaFalsa({ fallaSeleccion: true }), fuentes, cache: cacheMem() });
  assert.equal(b1.items.length, 10);
  assert.equal(b1.pregunta, null);
  assert.ok(b1.items.every(i => !i.sinIA && i.titular.startsWith('Titular')));
  const b = await generarBoletin(SUS, { ia: iaFalsa({ fallaResumen: true }), fuentes, cache: cacheMem() });
  assert.equal(b.modo, 'ia'); assert.ok(b.items.every(i => i.sinIA), 'si falla el resumen, texto de la fuente');
});

test('plan B: los resúmenes básicos no se guardan en la caché de resúmenes de IA', async () => {
  const cache = cacheMem();
  await generarBoletin(SUS, { ia: null, fuentes, cache });
  assert.equal(cache.m.size, 0);
});

// ---------- motor por pasos: lo caro se hace una vez y se comparte ----------
function iaContada(opciones = {}) {
  const ia = iaFalsa(opciones), cuenta = { filtrar: [], seleccionar: 0, clinicas: {} };
  const resumir = ia.resumir, seleccionar = ia.seleccionar;
  Object.assign(ia, {
    cuenta,
    filtrar: async ({ grupo, candidatos, max }, { cuenta: c } = {}) => {
      if (opciones.fallaFiltro) throw new Error('caída');
      cuenta.filtrar.push(grupo); c.usd += 0.001; c.llamadas++;
      return candidatos.slice().reverse().slice(0, max).map(a => a.id);
    },
    seleccionar: async (d, { cuenta: c } = {}) => { cuenta.seleccionar++; c.usd += 0.01; c.llamadas++; return seleccionar(d); },
    resumir: async (a, nivel, { clinica, cuenta: c } = {}) => { cuenta.clinicas[a.id] = clinica; c.usd += 0.002; c.llamadas++; await new Promise(r => setTimeout(r, 5)); return resumir(a, nivel); },
  });
  return ia;
}
const CORTA = { especialidad: 6, tema: 2 };

test('pasos: el filtrado previo se hace una vez por grupo y semana; la elección, una vez por perfil y vale para los tres niveles', async () => {
  const ia = iaContada(), cache = cacheMem();
  const b1 = await generarBoletin(SUS, { ia, fuentes, cache, listaCorta: CORTA });
  assert.deepEqual(ia.cuenta.filtrar, ['Urología', 'Heridas y úlceras'], 'Cocina tiene 2 candidatos: no hace falta lista corta');
  assert.ok(b1.items.filter(i => i.grupo === 'especialidad').every(i => ['pubmed:111', 'pubmed:110', 'pubmed:109', 'pubmed:108', 'pubmed:107', 'pubmed:106'].includes(i.id)), 'solo de la lista corta');
  await generarBoletin({ ...SUS, nivel: 2 }, { ia, fuentes, cache, listaCorta: CORTA });
  await generarBoletin({ ...SUS, nivel: 0, temas: ['Heridas y úlceras'] }, { ia, fuentes, cache, listaCorta: CORTA });
  assert.deepEqual(ia.cuenta.filtrar, ['Urología', 'Heridas y úlceras'], 'mismos grupos esta semana: no se vuelven a filtrar');
  assert.equal(ia.cuenta.seleccionar, 2, 'otro nivel, la misma elección; otros temas, elección nueva');
  await generarBoletin(SUS, { ia, fuentes: { ...fuentes, hoy: new Date(+hoy + 7 * 864e5) }, cache, listaCorta: CORTA });
  assert.equal(ia.cuenta.filtrar.length, 4, 'otra semana, lista nueva');
});

test('pasos: si el filtrado falla, se elige entre todos los candidatos', async () => {
  const b = await generarBoletin(SUS, { ia: iaContada({ fallaFiltro: true }), fuentes, cache: cacheMem(), listaCorta: CORTA, registro: { warn() {} } });
  assert.equal(b.items.length, 10);
  assert.equal(b.items[0].id, 'pubmed:100');
});

test('pasos: dos boletines a la vez no piden dos veces el mismo resumen, ni la misma elección', async () => {
  const ia = iaContada(), cache = cacheMem();
  await Promise.all([generarBoletin(SUS, { ia, fuentes, cache }), generarBoletin(SUS, { ia, fuentes, cache })]);
  assert.equal(ia.cuenta.seleccionar, 1);
  assert.equal(ia.resumidos.length, 10);
});

test('pasos: cada resumen sabe si la noticia es clínica (decide la gama del modelo)', async () => {
  const ia = iaContada();
  await generarBoletin(SUS, { ia, fuentes, cache: cacheMem() });
  assert.equal(ia.cuenta.clinicas['cocina:1'], false);
  assert.equal(ia.cuenta.clinicas['pubmed:100'], true);
});

test('pasos: el boletín lleva su coste (lo que ha pagado él y cuánto ha reutilizado), sin decir qué modelo se usa', async () => {
  const ia = iaContada(), cache = cacheMem();
  const b1 = await generarBoletin(SUS, { ia, fuentes, cache, listaCorta: CORTA });
  assert.equal(b1.coste.llamadas, 2 + 1 + 10);
  assert.ok(Math.abs(b1.coste.usd - (0.002 + 0.01 + 0.02)) < 1e-9);
  assert.equal(b1.coste.reutilizados, 0);
  const b2 = await generarBoletin(SUS, { ia, fuentes, cache, listaCorta: CORTA });
  assert.deepEqual(b2.coste, { usd: 0, llamadas: 0, reutilizados: 2 + 1 + 10 });
  assert.equal('modelo' in b1, false);
  const b0 = await generarBoletin(SUS, { ia: null, fuentes, cache: cacheMem() });
  assert.deepEqual(b0.coste, { usd: 0, llamadas: 0, reutilizados: 0 });
});

// ---------- Tormenta que baja a Chaparrón cuando la fuente no da para más ----------
const LARGO = 'Estudio aleatorizado con 412 pacientes. '.repeat(30);
function iaNiveles({ insuficiente = () => false } = {}) {
  const ia = iaFalsa(), pedidos = [];
  const resumir = ia.resumir;
  ia.resumir = async (a, nivel, op) => { pedidos.push({ id: a.id, nivel, completo: !!a.textoCompleto, largo: a.resumen.length }); const r = await resumir(a, nivel, op); return { ...r, suficiente: !insuficiente(a, nivel) }; };
  ia.pedidos = pedidos;
  return ia;
}
const conTextos = largos => ({ ...fuentes, buscarPubmed: async (q, o) => (await fuentes.buscarPubmed(q, o)).map(a => (largos.includes(a.id) ? { ...a, resumen: LARGO } : a)) });

test('Tormenta: la noticia clínica con poco texto se resume en Chaparrón, sin pasar por la gama potente, y se avisa', async () => {
  const ia = iaNiveles();
  const b = await generarBoletin({ ...SUS, nivel: 2 }, { ia, fuentes: conTextos(['pubmed:100']), cache: cacheMem() });
  const largo = b.items.find(i => i.id === 'pubmed:100'), corto = b.items.find(i => i.id === 'pubmed:101');
  assert.equal(largo.nivel, 2); assert.equal(largo.bajado, false);
  assert.equal(corto.nivel, 1); assert.equal(corto.bajado, true);
  assert.deepEqual(ia.pedidos.filter(p => p.id === 'pubmed:101').map(p => p.nivel), [1], 'directamente en Chaparrón');
  const cocina = b.items.find(i => i.grupo === 'Cocina');
  assert.equal(cocina.nivel, 2, 'lo no clínico se queda en Tormenta (la IA adapta el detalle)');
  assert.equal(b.nivel, 2);
});

test('Tormenta: si la IA dice que la fuente no da para Tormenta, se usa el resumen Chaparrón', async () => {
  const ia = iaNiveles({ insuficiente: (a, nivel) => nivel === 2 && a.id === 'pubmed:100' });
  const b = await generarBoletin({ ...SUS, nivel: 2 }, { ia, fuentes: conTextos(['pubmed:100']), cache: cacheMem() });
  const i = b.items.find(x => x.id === 'pubmed:100');
  assert.equal(i.nivel, 1); assert.equal(i.bajado, true); assert.match(i.resumen, /nivel 1/);
  assert.deepEqual(ia.pedidos.filter(p => p.id === 'pubmed:100').map(p => p.nivel), [2, 1]);
});

test('Tormenta: con texto completo en abierto, la IA lo lee entero aunque el abstract sea corto', async () => {
  const ia = iaNiveles(), vistos = [];
  const textoCompleto = async a => { vistos.push(a.id); return a.id === 'pubmed:101' ? { texto: `Resumen: ...\n\n## Results\n${LARGO}`, licencia: 'cc by', pmcid: 'PMC1' } : null; };
  const b = await generarBoletin({ ...SUS, nivel: 2 }, { ia, fuentes, cache: cacheMem(), textoCompleto });
  const i = b.items.find(x => x.id === 'pubmed:101');
  assert.equal(i.nivel, 2); assert.equal(i.textoCompleto, true);
  const p = ia.pedidos.find(x => x.id === 'pubmed:101');
  assert.equal(p.completo, true); assert.ok(p.largo > 1000);
  assert.ok(!vistos.includes('cocina:1'), 'solo para lo clínico');
  // en Chaparrón u Orbayu no se pide el texto completo
  vistos.length = 0;
  await generarBoletin({ ...SUS, nivel: 1 }, { ia, fuentes, cache: cacheMem(), textoCompleto });
  assert.equal(vistos.length, 0);
});

test('Tormenta: el resumen hecho con el texto completo se guarda aparte; la marca dice siempre de dónde salió', async () => {
  const ia = iaNiveles(), cache = cacheMem();
  let hay = false; const pedidas = [];
  const textoCompleto = async a => { pedidas.push(a.id); return hay && a.id === 'pubmed:100' ? { texto: `Resumen: ...\n\n## Results\n${LARGO}`, licencia: 'cc by', pmcid: 'PMC1' } : null; };
  const f = conTextos(['pubmed:100']);
  // 1) sin texto completo (Europe PMC caído): resumen con el abstract, sin la marca
  const b1 = await generarBoletin({ ...SUS, nivel: 2 }, { ia, fuentes: f, cache, textoCompleto });
  assert.equal(b1.items.find(i => i.id === 'pubmed:100').textoCompleto, false);
  // 2) ya hay texto completo: se resume con él (no vale el del abstract guardado) y lleva la marca
  hay = true;
  const b2 = await generarBoletin({ ...SUS, nivel: 2 }, { ia, fuentes: f, cache, textoCompleto });
  assert.equal(b2.items.find(i => i.id === 'pubmed:100').textoCompleto, true);
  assert.deepEqual(ia.pedidos.filter(p => p.id === 'pubmed:100').map(p => p.completo), [false, true]);
  assert.ok(cache.m.has('pubmed:100:2') && cache.m.has('pubmed:100:2:tc'));
  // 3) con el resumen del texto completo ya hecho, ni se vuelve a pedir el texto
  pedidas.length = 0;
  const b3 = await generarBoletin({ ...SUS, nivel: 2 }, { ia, fuentes: f, cache, textoCompleto });
  assert.equal(b3.items.find(i => i.id === 'pubmed:100').textoCompleto, true);
  assert.ok(pedidas.length > 0 && !pedidas.includes('pubmed:100'), 'solo se pide para las demás clínicas');
});

test('Tormenta: si la IA falla, la noticia sale sin resumir y sin decir «artículo completo»', async () => {
  const ia = iaNiveles();
  ia.resumir = async () => { throw new Error('IA caída'); };
  const textoCompleto = async a => (a.id === 'pubmed:101' ? { texto: `## Results\n${LARGO}`, licencia: 'cc by', pmcid: 'PMC1' } : null);
  const b = await generarBoletin({ ...SUS, nivel: 2 }, { ia, fuentes, cache: cacheMem(), textoCompleto, registro: { warn() {} } });
  const i = b.items.find(x => x.id === 'pubmed:101');
  assert.equal(i.sinIA, true); assert.equal(i.textoCompleto, false);
});

test('Chaparrón y Orbayu no cambian: el nivel pedido para todas', async () => {
  for (const nivel of [0, 1]) {
    const b = await generarBoletin({ ...SUS, nivel }, { ia: iaNiveles(), fuentes, cache: cacheMem() });
    assert.ok(b.items.every(i => i.nivel === nivel && !i.bajado));
  }
});
