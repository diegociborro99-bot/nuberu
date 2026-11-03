// Volver a entrar con el mismo correo: si ya está suscrito, llega un código de 6 cifras y, al escribirlo en la web,
// se entra en las preferencias. El código caduca, es de un solo uso y tiene límites de intentos y de envíos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crearApp } from '../../server/app.mjs';
import { crearAlmacen } from '../../server/almacen.mjs';
import { leerConfig } from '../../server/config.mjs';
import { componerCodigo } from '../../server/boletin/correo.mjs';

async function montar(env = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-a-'));
  const almacen = crearAlmacen(path.join(dir, 'n.json'));
  const codigos = [], boletines = [];
  let desfase = 0;
  const app = crearApp({
    ahora: () => Date.now() + desfase,
    config: leerConfig({ DATA_DIR: dir, NUBERU_URL: 'https://nuberu.test', ...env }), almacen, ia: null, registro: { error() {}, warn() {} },
    crearBoletin: async sus => ({ id: `b${Math.random().toString(36).slice(2)}`, creado: new Date().toISOString(), ...sus, items: [], pregunta: null, modo: 'ia' }),
    enviarBoletin: async (b, s) => { boletines.push({ para: s.email, id: b.id }); return { ok: true }; },
    enviarConfirmacion: async () => ({ ok: true }),
    enviarCodigo: async (s, codigo) => { codigos.push({ para: s.email, codigo }); return { ok: true }; },
    pagina: () => '<!doctype html>',
  });
  const srv = http.createServer(app).listen(0); await new Promise(r => srv.once('listening', r)); srv.unref();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const pedir = async (ruta, cuerpo, metodo = 'POST') => {
    const r = await fetch(base + ruta, { method: metodo, headers: { 'content-type': 'application/json' }, body: cuerpo && JSON.stringify(cuerpo) });
    return { status: r.status, datos: await r.json() };
  };
  const alta = (email, extra = {}) => almacen.crearSuscripcion({ id: email, token: `token-${email}`, email, prof: 'med', especialidad: 'Cardiología', temas: [], nivel: 1, activa: true, confirmada: true, ...extra });
  return { almacen, pedir, alta, codigos, boletines, adelantar: ms => { desfase += ms; }, cerrar: () => { srv.close(); rmSync(dir, { recursive: true, force: true }); } };
}
const EMAIL = 'ana.garcia@hospitaldejove.com';

test('acceso: con un correo que no está suscrito no se envía nada y la web sigue con el alta', async () => {
  const m = await montar();
  const r = await m.pedir('/api/acceso', { email: EMAIL });
  assert.equal(r.status, 200); assert.equal(r.datos.existente, false);
  assert.equal(m.codigos.length, 0);
  assert.equal((await m.pedir('/api/acceso', { email: 'x@gmail.com' })).status, 400, 'solo correos del hospital');
  m.cerrar();
});

test('acceso: con un correo suscrito llega un código de 6 cifras; la respuesta no lo lleva', async () => {
  const m = await montar();
  m.alta(EMAIL);
  const r = await m.pedir('/api/acceso', { email: ' Ana.Garcia@HospitalDeJove.com ' });
  assert.equal(r.status, 200); assert.equal(r.datos.existente, true);
  assert.equal(m.codigos.length, 1); assert.match(m.codigos[0].codigo, /^\d{6}$/);
  assert.doesNotMatch(JSON.stringify(r.datos), new RegExp(m.codigos[0].codigo));
  assert.equal(r.datos.token, undefined, 'sin el código no hay acceso');
  m.cerrar();
});

test('acceso: el código correcto da acceso a las preferencias; es de un solo uso', async () => {
  const m = await montar();
  m.alta(EMAIL);
  await m.pedir('/api/acceso', { email: EMAIL });
  const { codigo } = m.codigos[0];
  const mal = await m.pedir('/api/acceso/verificar', { email: EMAIL, codigo: codigo === '000000' ? '111111' : '000000' });
  assert.equal(mal.status, 400); assert.match(mal.datos.error, /incorrecto/i);
  const ok = await m.pedir('/api/acceso/verificar', { email: EMAIL, codigo: ` ${codigo.slice(0, 3)} ${codigo.slice(3)} ` });
  assert.equal(ok.status, 200);
  assert.equal(ok.datos.token, `token-${EMAIL}`);
  assert.equal(ok.datos.suscripcion.especialidad, 'Cardiología');
  const otra = await m.pedir('/api/acceso/verificar', { email: EMAIL, codigo });
  assert.equal(otra.status, 400, 'ya usado'); assert.match(otra.datos.error, /caducado|pide otro/i);
  m.cerrar();
});

test('acceso: el código caduca a los 15 minutos y uno nuevo anula el anterior', async () => {
  const m = await montar();
  m.alta(EMAIL);
  await m.pedir('/api/acceso', { email: EMAIL });
  m.adelantar(16 * 60e3);
  assert.equal((await m.pedir('/api/acceso/verificar', { email: EMAIL, codigo: m.codigos[0].codigo })).status, 400);
  await m.pedir('/api/acceso', { email: EMAIL });
  await m.pedir('/api/acceso', { email: EMAIL });
  const [, viejo, nuevo] = m.codigos.map(c => c.codigo);
  if (viejo !== nuevo) assert.equal((await m.pedir('/api/acceso/verificar', { email: EMAIL, codigo: viejo })).status, 400);
  assert.equal((await m.pedir('/api/acceso/verificar', { email: EMAIL, codigo: nuevo })).status, 200);
  m.cerrar();
});

test('acceso: tras 5 intentos fallidos el código deja de valer', async () => {
  const m = await montar();
  m.alta(EMAIL);
  await m.pedir('/api/acceso', { email: EMAIL });
  const { codigo } = m.codigos[0], falso = codigo === '123456' ? '654321' : '123456';
  for (let i = 0; i < 5; i++) assert.equal((await m.pedir('/api/acceso/verificar', { email: EMAIL, codigo: falso })).status, 400);
  const r = await m.pedir('/api/acceso/verificar', { email: EMAIL, codigo });
  assert.equal(r.status, 429); assert.match(r.datos.error, /código nuevo/i);
  m.cerrar();
});

test('acceso: como mucho 3 códigos por hora y persona', async () => {
  const m = await montar();
  m.alta(EMAIL);
  for (let i = 0; i < 3; i++) assert.equal((await m.pedir('/api/acceso', { email: EMAIL })).status, 200);
  const r = await m.pedir('/api/acceso', { email: EMAIL });
  assert.equal(r.status, 429); assert.match(r.datos.error, /código/i);
  assert.equal(m.codigos.length, 3);
  m.cerrar();
});

test('acceso: entrar con el código confirma el correo (si faltaba) y envía el boletín que estaba esperando', async () => {
  const m = await montar();
  const s = m.alta(EMAIL, { confirmada: false });
  m.almacen.guardarBoletin({ id: 'b-espera', creado: '', items: [] }, s.id);
  await m.pedir('/api/acceso', { email: EMAIL });
  const r = await m.pedir('/api/acceso/verificar', { email: EMAIL, codigo: m.codigos[0].codigo });
  assert.equal(r.status, 200); assert.equal(r.datos.suscripcion.confirmada, true);
  await new Promise(x => setTimeout(x, 30));
  assert.deepEqual(m.boletines.map(b => b.id), ['b-espera']);
  m.cerrar();
});

test('alta con un correo ya suscrito: no entra en la cuenta; se envía un código a ese correo', async () => {
  const m = await montar();
  m.alta(EMAIL);
  const r = await m.pedir('/api/suscripciones', { email: EMAIL, consentimiento: true, prof: 'med', especialidad: 'Urología', temas: [], nivel: 0 });
  assert.equal(r.status, 202); assert.equal(r.datos.existente, true); assert.equal(r.datos.token, undefined);
  assert.equal(m.codigos.length, 1);
  assert.equal(m.almacen.porEmail(EMAIL).especialidad, 'Cardiología', 'no ha cambiado nada');
  m.cerrar();
});

test('correo del código: el código bien visible, para quién es y qué hacer si no lo pediste', () => {
  const c = componerCodigo({ email: EMAIL }, '482913', { base: 'https://nuberu.test', hospital: 'Hospital de prueba' });
  assert.match(c.asunto, /código/i);
  assert.match(c.html, /482913/); assert.match(c.texto, /482913/);
  assert.match(c.texto, /15 minutos/);
  assert.match(c.texto, /no has sido tú/i);
  assert.match(c.html, /ana\.garcia@hospitaldejove\.com/);
});
