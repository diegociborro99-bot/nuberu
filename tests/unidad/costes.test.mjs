// Contador de gasto real de la IA: informe por día, semana y mes, con el coste medio por boletín; panel con clave.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crearApp } from '../../server/app.mjs';
import { crearAlmacen } from '../../server/almacen.mjs';
import { leerConfig } from '../../server/config.mjs';
import { informeCostes } from '../../server/costes.mjs';
import { semanaISO } from '../../server/semana.mjs';

const d = (usd, boletines, extra = {}) => ({ usd, llamadas: 10, enLote: 0, boletines, porTarea: { resumir: usd }, porGama: { ligero: usd }, ...extra });

test('informe: hoy, últimos 7 y 30 días y total, con coste medio por boletín y euros aproximados', () => {
  const gastos = { '2026-09-01': d(1, 10), '2026-10-20': d(0.5, 5), '2026-11-01': d(0.2, 4, { enLote: 0.1 }), '2026-11-03': d(0.3, 6) };
  const r = informeCostes(gastos, { hoy: '2026-11-03', cambio: 0.9 });
  assert.equal(r.hoy.usd, 0.3); assert.equal(r.hoy.boletines, 6); assert.equal(r.hoy.porBoletin, 0.05);
  assert.equal(r.semana.usd, 0.5); assert.equal(r.semana.boletines, 10); assert.equal(r.semana.enLote, 0.1);
  assert.equal(r.mes.usd, 1); assert.equal(r.total.usd, 2); assert.equal(r.total.boletines, 25);
  assert.equal(r.total.eur, 1.8);
  assert.deepEqual(r.total.porTarea, { resumir: 2 });
  assert.deepEqual(r.dias.map(x => x.dia), ['2026-11-03', '2026-11-01', '2026-10-20']);
  assert.equal(informeCostes({}, { hoy: '2026-11-03' }).hoy.porBoletin, null, 'sin boletines no hay media');
});

async function montar(env = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-c-'));
  const almacen = crearAlmacen(path.join(dir, 'n.json'));
  const app = crearApp({
    config: leerConfig({ DATA_DIR: dir, CONFIRMAR_CORREO: '0', NUBERU_URL: 'https://nuberu.test', ...env }), almacen, ia: null, registro: { error() {}, warn() {} },
    crearBoletin: async sus => ({ id: `b${Math.random().toString(36).slice(2)}`, creado: new Date().toISOString(), ...sus, items: [], pregunta: null, modo: 'ia', coste: { usd: 0.004, llamadas: 3, reutilizados: 7 } }),
    enviarBoletin: async () => ({ ok: true }), pagina: () => '<!doctype html>',
  });
  const srv = http.createServer(app).listen(0); await new Promise(r => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const pedir = async (ruta, { metodo = 'GET', cuerpo, cabeceras = {} } = {}) => {
    const r = await fetch(base + ruta, { method: metodo, headers: { 'content-type': 'application/json', ...cabeceras }, body: cuerpo && JSON.stringify(cuerpo) });
    return { status: r.status, tipo: r.headers.get('content-type') || '', datos: (r.headers.get('content-type') || '').includes('json') ? await r.json() : await r.text() };
  };
  return { almacen, pedir, cerrar: () => { srv.close(); rmSync(dir, { recursive: true, force: true }); } };
}
const CLAVE = 'una-clave-larga-de-prueba';

test('panel: sin NUBERU_ADMIN no existe; con clave equivocada, 401; con la buena, el informe del almacén', async () => {
  const sin = await montar();
  assert.equal((await sin.pedir('/api/admin/costes', { cabeceras: { 'x-nuberu-admin': CLAVE } })).status, 404);
  assert.equal((await sin.pedir('/admin')).status, 404);
  sin.cerrar();

  const m = await montar({ NUBERU_ADMIN: CLAVE });
  m.almacen.registrarGasto({ tarea: 'resumir', gama: 'ligero', usd: 0.002 });
  m.almacen.registrarGasto({ tarea: 'seleccionar', gama: 'intermedio', usd: 0.01, lote: true });
  assert.equal((await m.pedir('/api/admin/costes')).status, 401);
  assert.equal((await m.pedir('/api/admin/costes', { cabeceras: { 'x-nuberu-admin': 'otra' } })).status, 401);
  const r = await m.pedir('/api/admin/costes', { cabeceras: { 'x-nuberu-admin': CLAVE } });
  assert.equal(r.status, 200);
  assert.equal(r.datos.hoy.usd, 0.012); assert.equal(r.datos.hoy.llamadas, 2); assert.equal(r.datos.hoy.enLote, 0.01);
  assert.deepEqual(r.datos.hoy.porGama, { ligero: 0.002, intermedio: 0.01 });
  assert.doesNotMatch(JSON.stringify(r.datos), /claude|haiku|sonnet|opus/i, 'el panel habla de gamas, no de modelos');
  const pagina = await m.pedir('/admin');
  assert.equal(pagina.status, 200); assert.match(pagina.tipo, /text\/html/); assert.match(pagina.datos, /x-nuberu-admin/);
  m.cerrar();
});

test('panel: demasiados intentos desde la misma conexión, 429', async () => {
  const m = await montar({ NUBERU_ADMIN: CLAVE });
  let ultimo;
  for (let i = 0; i < 31; i++) ultimo = await m.pedir('/api/admin/costes', { cabeceras: { 'x-nuberu-admin': 'mala' } });
  assert.equal(ultimo.status, 429);
  m.cerrar();
});

test('una clave de administración demasiado corta no abre el panel', async () => {
  const m = await montar({ NUBERU_ADMIN: 'corta' });
  assert.equal((await m.pedir('/api/admin/costes', { cabeceras: { 'x-nuberu-admin': 'corta' } })).status, 404);
  m.cerrar();
});

test('boletín: el coste se guarda pero no sale al público; enviado por correo, cuenta como el de esta semana', async () => {
  const m = await montar();
  const alta = (await m.pedir('/api/suscripciones', { metodo: 'POST', cuerpo: { email: 'c@hospitaldejove.com', consentimiento: true, prof: 'med', especialidad: 'Cardiología', temas: [], nivel: 1 } })).datos;
  let t;
  for (let i = 0; i < 100 && t?.estado !== 'listo'; i++) { t = (await m.pedir(`/api/trabajos/${alta.trabajo}`, { cabeceras: { 'x-nuberu-token': alta.token } })).datos; await new Promise(r => setTimeout(r, 20)); }
  assert.equal(t.estado, 'listo');
  assert.equal('coste' in t.boletin, false);
  const s = m.almacen.porEmail('c@hospitaldejove.com');
  assert.equal(m.almacen.boletin(s.ultimoBoletin).coste.usd, 0.004);
  assert.equal(s.ultimaSemana, semanaISO());
  assert.equal(m.almacen.gastos()[Object.keys(m.almacen.gastos()).at(-1)].boletines, 1);
  m.cerrar();
});
