// Botones de la demo en el panel de administración: ver el correo de cualquier perfil (sin darse de alta) y
// enviar ya el boletín de la semana a una suscripción concreta. Solo con sesión de administración.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crearApp } from '../../server/app.mjs';
import { crearAlmacen } from '../../server/almacen.mjs';
import { leerConfig } from '../../server/config.mjs';
import { semanaISO } from '../../server/semana.mjs';

const ADMIN = { NUBERU_ADMIN_USUARIO: 'admin', NUBERU_ADMIN_CONTRASENA: 'Prueba-123', NUBERU_URL: 'https://nuberu.test' };
const espera = ms => new Promise(r => setTimeout(r, ms));

async function montar(env = ADMIN) {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-d-'));
  const almacen = crearAlmacen(path.join(dir, 'n.json'));
  const generados = [], enviados = [];
  const app = crearApp({
    config: leerConfig({ DATA_DIR: dir, ...env }), almacen, ia: null, registro: { error() {}, warn() {} },
    crearBoletin: async (sus, { progreso } = {}) => {
      progreso?.('buscando'); await espera(10); generados.push(sus);
      return { id: `b${generados.length}`, creado: new Date().toISOString(), ...sus, modo: 'ia', pregunta: null, fuentes: [],
        items: [{ id: 'pubmed:1', grupo: 'especialidad', etiqueta: 'Cardiología', tipo: 'Estudio', fuente: 'PubMed', clase: 'revista', url: 'https://pubmed.ncbi.nlm.nih.gov/1/', fecha: '2026-11-01', idioma: 'en', titular: `Titular para ${sus.especialidad}`, resumen: 'R', minutos: 2, sinIA: false, nivel: sus.nivel, bajado: false }] };
    },
    enviarBoletin: async (b, s, e) => { enviados.push({ para: s.email, boletin: b.id, enlaces: e }); return { ok: true }; },
    pagina: () => '<!doctype html>',
  });
  const srv = http.createServer(app).listen(0); await new Promise(r => srv.once('listening', r)); srv.unref();
  const base = `http://127.0.0.1:${srv.address().port}`;
  let token = null;
  const pedir = async (ruta, { metodo = 'GET', cuerpo } = {}) => {
    const r = await fetch(base + ruta, { method: metodo, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: cuerpo && JSON.stringify(cuerpo) });
    const tipo = r.headers.get('content-type') || '';
    return { status: r.status, datos: tipo.includes('json') ? await r.json() : await r.text() };
  };
  const entrar = async () => { token = (await pedir('/api/admin/sesion', { metodo: 'POST', cuerpo: { usuario: 'admin', contrasena: 'Prueba-123' } })).datos.token; };
  const hastaListo = async ruta => { for (let i = 0; i < 100; i++) { const r = await pedir(ruta); if (r.datos.estado !== 'en-curso') return r.datos; await espera(10); } throw new Error('no termina'); };
  const alta = (email, extra = {}) => almacen.crearSuscripcion({ id: email, token: `tok-${email}`, email, prof: 'enf', especialidad: 'Enfermería Pediátrica', temas: ['Vacunas'], nivel: 2, activa: true, confirmada: true, ...extra });
  return { almacen, pedir, entrar, hastaListo, alta, generados, enviados, cerrar: () => { srv.close(); rmSync(dir, { recursive: true, force: true }); } };
}
const PERFIL = { prof: 'med', especialidad: 'Cardiología', temas: ['Vacunas', 'Libros'], nivel: 1 };

test('demo: sin sesión de administración, nada', async () => {
  const m = await montar();
  assert.equal((await m.pedir('/api/admin/vista', { metodo: 'POST', cuerpo: PERFIL })).status, 401);
  assert.equal((await m.pedir('/api/admin/enviar', { metodo: 'POST', cuerpo: { email: 'a@hospitaldejove.com' } })).status, 401);
  m.cerrar();
});

test('ver el correo de cualquier perfil: se genera como uno de verdad y se devuelve su HTML, sin guardarlo en nadie', async () => {
  const m = await montar();
  await m.entrar();
  const r = await m.pedir('/api/admin/vista', { metodo: 'POST', cuerpo: PERFIL });
  assert.equal(r.status, 202); assert.ok(r.datos.trabajo);
  const t = await m.hastaListo(`/api/admin/vista/${r.datos.trabajo}`);
  assert.equal(t.estado, 'listo');
  assert.match(t.html, /Nuberu semanal/); assert.match(t.html, /Titular para Cardiología/);
  assert.doesNotMatch(t.html, /\/e\/[^"]+\.gif/, 'sin la imagen de apertura: verlo no cuenta como abrirlo');
  assert.deepEqual(m.generados[0], { prof: 'med', especialidad: 'Cardiología', temas: ['Vacunas', 'Libros'], nivel: 1 });
  assert.equal(m.almacen.boletines().length, 0);
  assert.equal((await m.pedir('/api/admin/vista', { metodo: 'POST', cuerpo: { ...PERFIL, especialidad: 'Inventada' } })).status, 400);
  assert.equal((await m.pedir('/api/admin/vista/no-existe')).status, 404);
  m.cerrar();
});

test('enviar ahora: a una suscripción activa y confirmada le llega ya el boletín de la semana, y cuenta como el de esta semana', async () => {
  const m = await montar();
  await m.entrar();
  const s = m.alta('ana@hospitaldejove.com');
  const r = await m.pedir('/api/admin/enviar', { metodo: 'POST', cuerpo: { email: ' Ana@HospitalDeJove.com ' } });
  assert.equal(r.status, 202);
  const t = await m.hastaListo(`/api/admin/enviar/${r.datos.trabajo}`);
  assert.equal(t.estado, 'listo'); assert.equal(t.envio.ok, true);
  assert.deepEqual(m.enviados.map(e => e.para), ['ana@hospitaldejove.com']);
  assert.equal(m.enviados[0].enlaces.base, 'https://nuberu.test');
  assert.deepEqual(m.generados[0], { prof: 'enf', especialidad: 'Enfermería Pediátrica', temas: ['Vacunas'], nivel: 2 });
  const b = m.almacen.boletin(s.ultimoBoletin);
  assert.equal(b.enviado, true); assert.equal(b.semana, semanaISO());
  assert.equal(s.ultimaSemana, semanaISO(), 'el lunes no se le vuelve a mandar');
  m.cerrar();
});

test('enviar ahora: correo desconocido, sin confirmar o de baja, no', async () => {
  const m = await montar();
  await m.entrar();
  m.alta('sin@hospitaldejove.com', { confirmada: false });
  m.alta('baja@hospitaldejove.com', { activa: false });
  const intento = email => m.pedir('/api/admin/enviar', { metodo: 'POST', cuerpo: { email } });
  assert.equal((await intento('nadie@hospitaldejove.com')).status, 404);
  const sin = await intento('sin@hospitaldejove.com');
  assert.equal(sin.status, 409); assert.match(sin.datos.error, /confirm/i);
  assert.equal((await intento('baja@hospitaldejove.com')).status, 409);
  assert.equal((await intento('x@gmail.com')).status, 400);
  assert.equal(m.enviados.length, 0);
  m.cerrar();
});

test('panel: la página trae los formularios de la demo con las especialidades y los temas', async () => {
  const m = await montar();
  const p = (await m.pedir('/admin')).datos;
  assert.match(p, /id="vista"/); assert.match(p, /id="enviar"/);
  assert.match(p, /Cardiología/); assert.match(p, /Enfermería Pediátrica/); assert.match(p, /Becas y financiación/);
  assert.match(p, /sandbox/, 'la vista previa va en un marco sin scripts');
  assert.equal(p.match(/<\/script>/gi).length, 1, 'los datos no rompen el script: un solo cierre');
  assert.doesNotMatch(p.slice(p.indexOf('const DATOS ='), p.indexOf('</script>')), /<\/?(script|svg)/i, 'dentro del script, «<» va escapado');
  // los temas que ya cubre la especialidad no se ofrecen en el formulario
  const datos = JSON.parse(p.match(/const DATOS = (.*);/)[1]);
  assert.deepEqual(datos.solapan['Pediatría y sus Áreas Específicas'], ['Pediatría']);
  m.cerrar();
});

test('enviar ahora: si se da de baja mientras se prepara, no se le envía', async () => {
  const m = await montar();
  await m.entrar();
  const s = m.alta('ana@hospitaldejove.com');
  const r = await m.pedir('/api/admin/enviar', { metodo: 'POST', cuerpo: { email: 'ana@hospitaldejove.com' } });
  assert.equal(r.status, 202);
  m.almacen.actualizar(s, { activa: false });   // la baja llega durante la generación
  const t = await m.hastaListo(`/api/admin/enviar/${r.datos.trabajo}`);
  assert.equal(t.estado, 'error'); assert.match(t.error, /baja/);
  assert.equal(m.enviados.length, 0);
  m.cerrar();
});

test('ver el correo: la vista previa cuenta como boletín generado (su gasto entra en «por boletín»)', async () => {
  const m = await montar();
  await m.entrar();
  const r = await m.pedir('/api/admin/vista', { metodo: 'POST', cuerpo: PERFIL });
  await m.hastaListo(`/api/admin/vista/${r.datos.trabajo}`);
  const c = await m.pedir('/api/admin/costes');
  assert.equal(c.datos.hoy.boletines, 1);
  m.cerrar();
});
