// Fechas para ti: la IA deduce quién es cada perfil y busca en la web congresos, plazos, normas y días mundiales;
// el código solo acepta las fechas que se leen tal cual en una página que la IA ha abierto, y las reparte a cada
// persona según su especialidad y sus temas, con «Añadir al calendario».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gruposDe, quien, citaConfirma, validarFechas, crearAgenda, calendario } from '../../server/boletin/fechas.mjs';
import { crearIA } from '../../server/boletin/ia.mjs';
import { costeUso } from '../../server/boletin/modelos.mjs';
import { crearAlmacen } from '../../server/almacen.mjs';
import { crearApp } from '../../server/app.mjs';
import { leerConfig } from '../../server/config.mjs';
import { componerCorreo } from '../../server/boletin/correo.mjs';

const HOY = new Date('2026-11-03T10:00:00Z');
const PAGINA_SEC = 'Inicio › Congresos. SEC 2027. El Congreso de la Salud Cardiovascular se celebrará del 22 al 24 de octubre de 2027 en Bilbao. Envío de comunicaciones: hasta el 15 de marzo de 2027.';
const PAGINA_OMS = 'World Heart Day is celebrated every year on 29 September. Join the campaign.';
const paginas = new Map([['sec.es/congreso', PAGINA_SEC], ['who.int/world-heart-day', PAGINA_OMS]]);
const f = extra => ({ titulo: 'Congreso SEC 2027', tipo: 'congreso', inicio: '2027-10-22', fin: '2027-10-24', lugar: 'Bilbao', organiza: 'Sociedad Española de Cardiología',
  url: 'https://www.sec.es/congreso/', cita: 'se celebrará del 22 al 24 de octubre de 2027 en Bilbao', porQue: 'Es el gran congreso nacional de tu especialidad.', ...extra });

test('quién es: la especialidad dice la profesión; los temas, el interés', () => {
  assert.deepEqual(gruposDe({ especialidad: 'Cardiología', temas: ['Becas y financiación'] }), ['esp:Cardiología', 'tema:Becas y financiación']);
  assert.match(quien('esp:Cardiología').texto, /Medicina/);
  assert.match(quien('esp:Cardiología').texto, /Cardiología/);
  assert.match(quien('esp:Enfermería Pediátrica').texto, /Enfermería/);
  assert.match(quien('tema:Becas y financiación').texto, /Becas y financiación/);
});

test('la cita confirma la fecha: día y mes (en español o inglés, o en cifras)', () => {
  assert.equal(citaConfirma('del 22 al 24 de octubre de 2027', '2027-10-22'), true);
  assert.equal(citaConfirma('October 22–24, 2027', '2027-10-22'), true);
  assert.equal(citaConfirma('celebrated every year on 29 September', '2027-09-29'), true);
  assert.equal(citaConfirma('plazo hasta el 15/03/2027', '2027-03-15'), true);
  assert.equal(citaConfirma('Inscripción: 1 dic. 2026', '2026-12-01'), true);
  assert.equal(citaConfirma('del 22 al 24 de octubre de 2027', '2027-10-23'), false, 'otro día');
  assert.equal(citaConfirma('del 22 al 24 de octubre de 2027', '2027-11-22'), false, 'otro mes');
  assert.equal(citaConfirma('se celebrará en 2027', '2027-10-22'), false);
});

test('validar: solo fechas que se leen tal cual en una página abierta, futuras y en los próximos 12 meses', () => {
  const propuesta = { fechas: [
    f(),
    f({ titulo: 'Plazo de comunicaciones SEC', tipo: 'plazo', inicio: '2027-03-15', fin: '', cita: 'Envío de comunicaciones: hasta el 15 de marzo de 2027.' }),
    f({ titulo: 'Día Mundial del Corazón', tipo: 'dia-mundial', inicio: '2027-09-29', fin: '', url: 'https://who.int/world-heart-day', cita: 'celebrated every year on 29 September' }),
    f({ titulo: 'Inventada: sin abrir la página', url: 'https://otra.org/x' }),
    f({ titulo: 'Inventada: la frase no está', cita: 'se celebrará del 22 al 24 de octubre de 2027 en Madrid' }),
    f({ titulo: 'La frase no dice esa fecha', inicio: '2027-10-25', fin: '' }),
    f({ titulo: 'Ya pasada', inicio: '2026-10-01', fin: '', cita: 'Envío de comunicaciones: hasta el 15 de marzo de 2027.' }),
    f({ titulo: 'Demasiado lejos', inicio: '2028-03-15', fin: '', cita: 'Envío de comunicaciones: hasta el 15 de marzo de 2027.' }),
    f({ titulo: 'Fecha imposible', inicio: '2027-02-30' }),
    f(),
  ] };
  const { fechas, descartadas } = validarFechas(propuesta, { grupo: 'esp:Cardiología', paginas, hoy: HOY });
  assert.deepEqual(fechas.map(x => x.titulo), ['Plazo de comunicaciones SEC', 'Día Mundial del Corazón', 'Congreso SEC 2027'], 'ordenadas por fecha y sin repetir');
  assert.equal(descartadas, 7);
  const c = fechas[2];
  assert.equal(c.fin, '2027-10-24'); assert.equal(c.lugar, 'Bilbao'); assert.equal(c.url, 'https://www.sec.es/congreso/');
  assert.match(c.id, /^[a-f0-9]{12}$/); assert.equal(c.grupo, 'esp:Cardiología');
  assert.equal(c.cita, undefined, 'la cita solo sirve para comprobar');
  // el fin que la cita no confirma se descarta, pero la fecha se queda
  const sinFin = validarFechas({ fechas: [f({ fin: '2027-10-30' })] }, { grupo: 'g', paginas, hoy: HOY }).fechas[0];
  assert.equal(sinFin.fin, '');
  // comillas, guiones y espacios distintos entre la página y la cita no importan
  const raro = new Map([['ej.org', 'Jornada   «Cuidados»:\n 3 – 5 de febrero de 2027']]);
  assert.equal(validarFechas({ fechas: [f({ url: 'http://ej.org/', inicio: '2027-02-03', fin: '', cita: 'Jornada "Cuidados": 3 - 5 de febrero de 2027' })] }, { grupo: 'g', paginas: raro, hoy: HOY }).fechas.length, 1);
  assert.equal(validarFechas({ fechas: [f({ tipo: 'fiesta' })] }, { grupo: 'g', paginas, hoy: HOY }).fechas[0].tipo, 'otro');
});

// ---------- búsqueda con la IA (cliente falso) ----------
const USO = { input_tokens: 20000, output_tokens: 1500, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, server_tool_use: { web_search_requests: 3 } };
const leida = (url, texto) => ({ type: 'web_fetch_tool_result', tool_use_id: 'f1', content: { type: 'web_fetch_result', url, retrieved_at: null, content: { type: 'document', title: 'x', citations: null, source: { type: 'text', media_type: 'text/plain', data: texto } } } });
const guardar = fechas => ({ type: 'tool_use', id: 't1', name: 'guardar_fechas', input: { fechas } });

test('IA: busca con la web (gama intermedia, sin inventar), abre las páginas y guarda las fechas con una herramienta estricta', async () => {
  const llamadas = [];
  const respuestas = [
    { stop_reason: 'pause_turn', content: [{ type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'congreso cardiología 2027' } }, leida('https://www.sec.es/congreso', PAGINA_SEC)], usage: USO },
    { stop_reason: 'tool_use', content: [leida('https://who.int/world-heart-day', PAGINA_OMS), guardar([f()])], usage: USO },
  ];
  const cliente = { beta: { messages: { create: async p => { llamadas.push(structuredClone(p)); return respuestas.shift(); } } } };
  const gastos = [];
  const ia = crearIA({ cliente, registro: { warn() {} }, contador: g => gastos.push(g) });
  const cuenta = { usd: 0, llamadas: 0 };
  const r = await ia.investigarFechas({ grupo: 'esp:Cardiología', quien: quien('esp:Cardiología'), hoy: HOY }, { cuenta });
  assert.deepEqual(r.propuesta.fechas.map(x => x.titulo), ['Congreso SEC 2027']);
  assert.deepEqual([...r.paginas.keys()].sort(), ['sec.es/congreso', 'who.int/world-heart-day']);
  const p = llamadas[0];
  assert.equal(p.model, 'claude-sonnet-5-5');
  const nombres = p.tools.map(t => t.name);
  assert.deepEqual(nombres, ['web_search', 'web_fetch', 'guardar_fechas']);
  assert.equal(p.tools[2].strict, true);
  assert.match(p.system[0].text, /no inventes/i);
  assert.match(p.system[0].text, /web_fetch/);
  assert.match(p.messages[0].content, /2026-11-03/);
  assert.match(p.messages[0].content, /Cardiología/);
  assert.equal(llamadas[1].messages.length, 2, 'tras pause_turn se reenvía el turno tal cual, sin «continúa»');
  assert.equal(cuenta.llamadas, 2);
  assert.ok(Math.abs(cuenta.usd - 2 * costeUso('claude-sonnet-5-5', USO)) < 1e-12);
  assert.ok(costeUso('claude-sonnet-5-5', USO) > costeUso('claude-sonnet-5-5', { ...USO, server_tool_use: null }), 'las búsquedas web se pagan aparte');
  assert.deepEqual(gastos.map(g => g.tarea), ['fechas', 'fechas']);
});

test('IA: si termina sin guardar, se le pide que guarde lo que tenga (una vez)', async () => {
  const respuestas = [{ stop_reason: 'end_turn', content: [{ type: 'text', text: 'He encontrado…' }], usage: USO }, { stop_reason: 'tool_use', content: [guardar([])], usage: USO }];
  const llamadas = [];
  const cliente = { beta: { messages: { create: async p => { llamadas.push(structuredClone(p)); return respuestas.shift(); } } } };
  const r = await crearIA({ cliente, registro: { warn() {} } }).investigarFechas({ grupo: 'tema:Libros', quien: quien('tema:Libros'), hoy: HOY });
  assert.deepEqual(r.propuesta.fechas, []);
  assert.match(llamadas[1].messages.at(-1).content, /guardar_fechas/);
});

// ---------- agenda: una búsqueda por grupo cada 4 semanas, compartida por todos ----------
function montarAgenda({ falla = () => false } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-f-'));
  const almacen = crearAlmacen(path.join(dir, 'n.json'));
  let reloj = HOY;
  const buscados = [];
  const ia = {
    investigarFechas: async ({ grupo }) => {
      buscados.push(grupo);
      await new Promise(r => setTimeout(r, 5));
      if (falla(grupo)) throw new Error('caída');
      if (grupo === 'esp:Cardiología') return { propuesta: { fechas: [f(), f({ titulo: 'Plazo de comunicaciones SEC', tipo: 'plazo', inicio: '2026-12-15', fin: '', cita: 'Envío de comunicaciones: hasta el 15 de diciembre de 2026.' })] }, paginas: new Map([['sec.es/congreso', PAGINA_SEC.replace('15 de marzo de 2027', '15 de diciembre de 2026')]]) };
      return { propuesta: { fechas: [f({ titulo: 'Convocatoria de becas', tipo: 'plazo', inicio: '2026-11-20', fin: '', url: 'https://becas.es/', cita: 'Solicitudes hasta el 20 de noviembre de 2026' })] }, paginas: new Map([['becas.es', 'Solicitudes hasta el 20 de noviembre de 2026.']]) };
    },
  };
  const agenda = crearAgenda({ almacen, ia, ahora: () => reloj, registro: { warn() {}, log() {}, error() {} } });
  return { almacen, agenda, buscados, en: d => { reloj = d; }, cerrar: () => rmSync(dir, { recursive: true, force: true }) };
}
const PERFIL = { prof: 'med', especialidad: 'Cardiología', temas: ['Becas y financiación'], nivel: 1 };

test('agenda: cada grupo se busca una vez (aunque lo pidan varios a la vez) y se renueva a las 4 semanas', async () => {
  const m = montarAgenda();
  await Promise.all([m.agenda.asegurar(PERFIL), m.agenda.asegurar(PERFIL), m.agenda.asegurar({ ...PERFIL, nivel: 2 })]);
  assert.deepEqual(m.buscados.sort(), ['esp:Cardiología', 'tema:Becas y financiación']);
  await m.agenda.asegurar(PERFIL);
  assert.equal(m.buscados.length, 2, 'ya están');
  m.en(new Date(+HOY + 29 * 864e5));
  await m.agenda.asegurar(PERFIL);
  assert.equal(m.buscados.length, 4, 'a las 4 semanas, otra vez');
  m.cerrar();
});

test('agenda: a cada persona, sus fechas de las próximas semanas, por orden y como mucho 5', async () => {
  const m = montarAgenda();
  await m.agenda.asegurar(PERFIL);
  const fs = m.agenda.para(PERFIL);
  assert.deepEqual(fs.map(x => x.titulo), ['Convocatoria de becas', 'Plazo de comunicaciones SEC'], 'el congreso de octubre de 2027 aún queda lejos');
  assert.ok(fs.every(x => x.porQue && x.url && x.id));
  assert.deepEqual(m.agenda.para({ ...PERFIL, temas: [] }).map(x => x.titulo), ['Plazo de comunicaciones SEC'], 'sin el tema, sin sus fechas');
  assert.equal(m.agenda.para(PERFIL, { dias: 400 }).length, 3);
  assert.equal(m.agenda.buscar(fs[0].id).titulo, 'Convocatoria de becas');
  m.cerrar();
});

test('agenda: si la búsqueda falla, se conservan las fechas que había y se reintenta al día siguiente', async () => {
  let caida = false;
  const m = montarAgenda({ falla: () => caida });
  await m.agenda.asegurar(PERFIL);
  m.en(new Date(+HOY + 29 * 864e5)); caida = true;
  await m.agenda.asegurar(PERFIL);
  assert.equal(m.agenda.para(PERFIL, { dias: 400 }).length >= 1, true, 'siguen las de antes');
  await m.agenda.asegurar(PERFIL);
  assert.equal(m.buscados.length, 4, 'no se reintenta en el mismo día');
  m.en(new Date(+HOY + 30.5 * 864e5)); caida = false;
  await m.agenda.asegurar(PERFIL);
  assert.equal(m.buscados.length, 6);
  m.cerrar();
});

test('calendario: evento de día completo, con fin incluido y textos escapados', () => {
  const ics = calendario({ ...f(), id: 'abc123def456', titulo: 'Congreso; SEC, 2027' }, { ahora: HOY });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART;VALUE=DATE:20271022\r\n/);
  assert.match(ics, /DTEND;VALUE=DATE:20271025\r\n/, 'el día siguiente al último');
  assert.match(ics, /SUMMARY:Congreso\\; SEC\\, 2027\r\n/);
  assert.match(ics, /URL:https:\/\/www\.sec\.es\/congreso\/\r\n/);
  assert.match(ics, /UID:abc123def456@nuberu\r\n/);
  assert.match(calendario({ ...f(), fin: '', id: 'x' }, { ahora: HOY }), /DTEND;VALUE=DATE:20271023\r\n/);
});

test('calendario por la web: /api/fechas/<id>.ics da el evento; uno desconocido, 404', async () => {
  const m = montarAgenda();
  await m.agenda.asegurar(PERFIL);
  const id = m.agenda.para(PERFIL)[0].id;
  const app = crearApp({ config: leerConfig({ DATA_DIR: '/tmp/x' }), almacen: m.almacen, agenda: m.agenda, ia: null, crearBoletin: async () => ({}), enviarBoletin: async () => ({ ok: true }), pagina: () => '', registro: { error() {} } });
  const srv = http.createServer(app).listen(0); await new Promise(r => srv.once('listening', r)); srv.unref();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const r = await fetch(`${base}/api/fechas/${id}.ics`);
  assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/calendar/);
  assert.match(await r.text(), /SUMMARY:Convocatoria de becas/);
  assert.equal((await fetch(`${base}/api/fechas/000000000000.ics`)).status, 404);
  srv.close(); m.cerrar();
});

test('correo: sección «Fechas que vienen» con fecha, motivo, enlace a la fuente y «Añadir al calendario»', () => {
  const enlaces = { base: 'https://nuberu.test', web: 'w', masComplejo: 'a', masSencillo: 'b', anadirTema: 'c', preferencias: 'd', baja: 'e', pregunta: 'f', bajaUnClic: 'g', confirmar: 'h', apertura: 'i' };
  const b = { id: 'b1', creado: HOY.toISOString(), especialidad: 'Cardiología', prof: 'med', temas: [], nivel: 1, modo: 'ia', pregunta: null, fuentes: [],
    items: [{ id: 'n1', grupo: 'especialidad', etiqueta: 'Cardiología', tipo: 'Estudio', fuente: 'PubMed', clase: 'revista', url: 'https://pubmed.ncbi.nlm.nih.gov/1/', fecha: '2026-11-01', idioma: 'en', titular: 'T', resumen: 'R', minutos: 2, sinIA: false }],
    fechas: [{ id: 'abc123def456', titulo: 'Plazo de comunicaciones SEC', tipo: 'plazo', inicio: '2026-12-15', fin: '', lugar: '', organiza: 'SEC', url: 'https://www.sec.es/congreso/', porQue: 'Para presentar tu trabajo en el congreso.', grupo: 'esp:Cardiología' }] };
  const c = componerCorreo(b, { email: 'a@b.c', estrellas: 0 }, enlaces, {});
  assert.match(c.html, /Fechas que vienen/);
  assert.match(c.html, /Plazo de comunicaciones SEC/);
  assert.match(c.html, /15 dic/);
  assert.match(c.html, /https:\/\/nuberu\.test\/api\/fechas\/abc123def456\.ics/);
  assert.match(c.texto, /Fechas que vienen/);
  assert.match(c.texto, /Plazo de comunicaciones SEC/);
  const sin = componerCorreo({ ...b, fechas: [] }, { email: 'a@b.c' }, enlaces, {});
  assert.doesNotMatch(sin.html, /Fechas que vienen/);
});
