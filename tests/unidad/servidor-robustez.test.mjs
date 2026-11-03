// Servidor ante una demo pública: límites que no se saltan con cabeceras, cola de generación, baja durante
// la generación, token fuera de la dirección, enlaces solo a la dirección pública y almacén que sí se guarda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crearApp } from '../../server/app.mjs';
import { crearAlmacen } from '../../server/almacen.mjs';
import { leerConfig } from '../../server/config.mjs';

const ALTA = { consentimiento: true, prof: 'med', especialidad: 'Cardiología', temas: [], nivel: 1 };
const espera = ms => new Promise(r => setTimeout(r, ms));

async function montar(env = {}, deps = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-r-'));
  const almacen = crearAlmacen(path.join(dir, 'n.json'));
  const enviados = [];
  const app = crearApp({
    config: leerConfig({ DATA_DIR: dir, CONFIRMAR_CORREO: '0', ...env }), almacen, ia: null, registro: { error() {}, warn() {} },
    crearBoletin: async sus => ({ id: `b${Math.random()}`, creado: new Date().toISOString(), ...sus, items: [], pregunta: null, modo: 'basico' }),
    enviarBoletin: async (b, s, e) => { enviados.push({ para: s.email, enlaces: e }); return { ok: true }; },
    enviarCodigo: async () => ({ ok: true }),
    pagina: () => '<!doctype html>', ...deps,
  });
  const srv = http.createServer(app).listen(0); await new Promise(r => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const pedir = async (ruta, { metodo = 'GET', cuerpo, cabeceras = {} } = {}) => {
    const r = await fetch(base + ruta, { method: metodo, redirect: 'manual', headers: { 'content-type': 'application/json', ...cabeceras }, body: cuerpo && JSON.stringify(cuerpo) });
    return { status: r.status, cabeceras: r.headers, datos: (r.headers.get('content-type') || '').includes('json') ? await r.json() : await r.text() };
  };
  const cerrar = () => { srv.close(); rmSync(dir, { recursive: true, force: true }); };
  return { pedir, enviados, almacen, cerrar, base, dir };
}
const alta = (pedir, email, cab = {}) => pedir('/api/suscripciones', { metodo: 'POST', cuerpo: { ...ALTA, email }, cabeceras: cab });
// fetch no deja cambiar la cabecera Host: para simularla se usa http.request
function altaConHost(base, email, host) {
  const u = new URL(base), cuerpo = JSON.stringify({ ...ALTA, email });
  return new Promise((res, rej) => {
    const r = http.request({ hostname: u.hostname, port: u.port, path: '/api/suscripciones', method: 'POST', headers: { host, 'content-type': 'application/json', 'content-length': Buffer.byteLength(cuerpo) } }, rr => {
      let d = ''; rr.on('data', x => { d += x; }); rr.on('end', () => res({ status: rr.statusCode, datos: JSON.parse(d) }));
    });
    r.on('error', rej); r.end(cuerpo);
  });
}
async function hasta(fn, ms = 3000) { const fin = Date.now() + ms; while (Date.now() < fin) { const v = await fn(); if (v) return v; await espera(20); } throw new Error('tiempo agotado'); }

test('IP: cuenta la última entrada de X-Forwarded-For (la que añade el proxy), no la que manda el cliente', async () => {
  const m = await montar({ LIMITE_ALTAS_IP: '2' });
  try {
    const estados = [];
    for (let i = 0; i < 4; i++) estados.push((await alta(m.pedir, `p${i}@hospitaldejove.com`, { 'x-forwarded-for': `10.0.0.${i}, 81.0.0.7` })).status);
    assert.deepEqual(estados, [201, 201, 429, 429]);
  } finally { m.cerrar(); }
});

test('por defecto, muchas personas en la misma wifi pueden darse de alta (100 por conexión y hora)', async () => {
  assert.equal(leerConfig({}).limites.altasIP, 100);
});

test('tope global de altas por hora, aunque cambien las IP', async () => {
  const m = await montar({ LIMITE_ALTAS_HORA: '3' });
  try {
    const estados = [];
    for (let i = 0; i < 5; i++) estados.push((await alta(m.pedir, `g${i}@hospitaldejove.com`, { 'x-forwarded-for': `81.0.0.${i}` })).status);
    assert.deepEqual(estados, [201, 201, 201, 429, 429]);
  } finally { m.cerrar(); }
});

test('cola de generación: como mucho N boletines a la vez; los demás esperan su turno y lo saben', async () => {
  const pendientes = [];
  const m = await montar({ LIMITE_TRABAJOS_SIMULTANEOS: '2' }, {
    crearBoletin: sus => new Promise(res => pendientes.push(() => res({ id: `b${pendientes.length}`, creado: new Date().toISOString(), ...sus, items: [], pregunta: null, modo: 'basico' }))),
  });
  try {
    const r = [];
    for (let i = 0; i < 3; i++) r.push((await alta(m.pedir, `c${i}@hospitaldejove.com`)).datos);
    await hasta(() => pendientes.length === 2);
    const t3 = (await m.pedir(`/api/trabajos/${r[2].trabajo}`, { cabeceras: { 'x-nuberu-token': r[2].token } })).datos;
    assert.equal(t3.fase, 'cola'); assert.deepEqual(t3.detalle, { posicion: 1 });
    assert.equal(pendientes.length, 2, 'el tercero aún no ha empezado');
    pendientes[0]();
    await hasta(() => pendientes.length === 3);
    pendientes[1](); pendientes[2]();
    for (const x of r) await hasta(async () => (await m.pedir(`/api/trabajos/${x.trabajo}`, { cabeceras: { 'x-nuberu-token': x.token } })).datos.estado === 'listo');
  } finally { m.cerrar(); }
});

test('si se da de baja mientras se genera, el boletín no se envía', async () => {
  let soltar;
  const m = await montar({}, { crearBoletin: sus => new Promise(res => { soltar = () => res({ id: 'b1', creado: new Date().toISOString(), ...sus, items: [], pregunta: null, modo: 'basico' }); }) });
  try {
    const { token, trabajo } = (await alta(m.pedir, 'baja@hospitaldejove.com')).datos;
    await hasta(() => soltar);
    await m.pedir('/api/suscripcion/baja', { metodo: 'POST', cuerpo: { t: token } });
    soltar();
    const t = await hasta(async () => { const d = (await m.pedir(`/api/trabajos/${trabajo}?t=${token}`)).datos; return d.estado === 'listo' && d; });
    assert.equal(m.enviados.length, 0);
    assert.equal(t.envio.ok, false); assert.match(t.envio.error, /baja/);
  } finally { m.cerrar(); }
});

test('el token puede ir en una cabecera en lugar de en la dirección', async () => {
  const m = await montar();
  try {
    const { token } = (await alta(m.pedir, 'cab@hospitaldejove.com')).datos;
    const r = await m.pedir('/api/suscripcion', { cabeceras: { 'x-nuberu-token': token } });
    assert.equal(r.status, 200); assert.equal(r.datos.suscripcion.email, 'cab@hospitaldejove.com');
  } finally { m.cerrar(); }
});

test('sin NUBERU_URL, los enlaces del correo nunca usan un Host ajeno (no se envía)', async () => {
  const m = await montar();
  try {
    const { token, trabajo } = (await altaConHost(m.base, 'host@hospitaldejove.com', 'atacante.example')).datos;
    const t = await hasta(async () => { const d = (await m.pedir(`/api/trabajos/${trabajo}?t=${token}`)).datos; return d.estado !== 'en-curso' && d; });
    assert.equal(m.enviados.length, 0);
    assert.match(t.envio.error, /NUBERU_URL/);
  } finally { m.cerrar(); }
  const m2 = await montar({ NUBERU_URL: 'https://nuberu.example.org/' });
  try {
    await altaConHost(m2.base, 'ok@hospitaldejove.com', 'atacante.example');
    await hasta(() => m2.enviados.length === 1);
    assert.equal(m2.enviados[0].enlaces.base, 'https://nuberu.example.org');
  } finally { m2.cerrar(); }
});

test('abrir en el navegador la dirección de baja en un clic lleva a la página de baja', async () => {
  const m = await montar();
  try {
    const { token } = (await alta(m.pedir, 'get@hospitaldejove.com')).datos;
    const r = await m.pedir(`/api/baja-un-clic?t=${token}`);
    assert.equal(r.status, 303);
    assert.equal(r.cabeceras.get('location'), `/?t=${token}&accion=baja`);
    assert.equal((await m.pedir(`/api/suscripcion?t=${token}`)).datos.suscripcion.activa, true, 'abrirla no da de baja');
  } finally { m.cerrar(); }
});

test('códigos para entrar: como mucho 3 por correo y hora', async () => {
  const m = await montar();
  try {
    await alta(m.pedir, 'rep@hospitaldejove.com');
    const estados = [];
    for (let i = 0; i < 4; i++) estados.push((await alta(m.pedir, 'rep@hospitaldejove.com')).status);
    assert.deepEqual(estados, [202, 202, 202, 429]);
  } finally { m.cerrar(); }
});

test('almacén: con cambios continuos se guarda igualmente (como mucho cada 200 ms)', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-a-'));
  const ruta = path.join(dir, 'n.json'), a = crearAlmacen(ruta);
  try {
    const s = a.crearSuscripcion({ id: 'x', token: 't', email: 'x@y.z', temas: [] });
    for (let i = 0; i < 12; i++) { a.actualizar(s, { nivel: i % 3 }); await espera(50); }
    assert.ok(existsSync(ruta), 'se ha escrito durante la ráfaga');
  } finally { await a.guardarYa(); rmSync(dir, { recursive: true, force: true }); }
});
