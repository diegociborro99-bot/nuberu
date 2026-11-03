// Confirmación del correo (doble opt-in): el boletín se ve en la web al momento, pero por correo solo sale
// un enlace de confirmación; al confirmar, se envía el boletín. Quien ya estaba suscrito cuenta como confirmado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crearApp } from '../../server/app.mjs';
import { crearAlmacen } from '../../server/almacen.mjs';
import { leerConfig } from '../../server/config.mjs';
import { componerConfirmacion } from '../../server/boletin/correo.mjs';

const ALTA = { consentimiento: true, prof: 'med', especialidad: 'Cardiología', temas: [], nivel: 1 };
const espera = ms => new Promise(r => setTimeout(r, ms));
async function hasta(fn, ms = 3000) { const fin = Date.now() + ms; while (Date.now() < fin) { const v = await fn(); if (v) return v; await espera(20); } throw new Error('tiempo agotado'); }

async function montar(env = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-c-'));
  const almacen = crearAlmacen(path.join(dir, 'n.json'));
  const boletines = [], confirmaciones = [], codigos = [];
  const app = crearApp({
    config: leerConfig({ DATA_DIR: dir, ...env }), almacen, ia: null, registro: { error() {}, warn() {} },
    crearBoletin: async sus => ({ id: `b${Date.now()}${Math.random()}`, creado: new Date().toISOString(), ...sus, items: [], pregunta: null, modo: 'basico' }),
    enviarBoletin: async (b, s, e) => { boletines.push({ id: b.id, para: s.email, enlaces: e }); return { ok: true }; },
    enviarConfirmacion: async (s, e) => { confirmaciones.push({ para: s.email, enlaces: e }); return { ok: true }; },
    enviarCodigo: async (s, codigo) => { codigos.push({ para: s.email, codigo }); return { ok: true }; }, pagina: () => '<!doctype html>',
  });
  const srv = http.createServer(app).listen(0); await new Promise(r => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const pedir = async (ruta, { metodo = 'GET', cuerpo, cabeceras = {} } = {}) => {
    const r = await fetch(base + ruta, { method: metodo, headers: { 'content-type': 'application/json', ...cabeceras }, body: cuerpo && JSON.stringify(cuerpo) });
    return { status: r.status, datos: await r.json() };
  };
  return { pedir, boletines, confirmaciones, codigos, almacen, base, cerrar: () => { srv.close(); rmSync(dir, { recursive: true, force: true }); } };
}
const trabajo = (m, id, t) => hasta(async () => { const d = (await m.pedir(`/api/trabajos/${id}`, { cabeceras: { 'x-nuberu-token': t } })).datos; return d.estado !== 'en-curso' && d; });

test('alta nueva: el boletín se genera (se ve en la web) pero por correo solo sale la confirmación', async () => {
  const m = await montar();
  try {
    const r = (await m.pedir('/api/suscripciones', { metodo: 'POST', cuerpo: { ...ALTA, email: 'a@hospitaldejove.com' } })).datos;
    assert.equal(r.suscripcion.confirmada, false);
    const t = await trabajo(m, r.trabajo, r.token);
    assert.equal(t.estado, 'listo'); assert.ok(t.boletin, 'boletín para la web');
    assert.deepEqual(t.envio, { ok: true, confirmacion: true });
    assert.equal(m.boletines.length, 0, 'ningún boletín por correo sin confirmar');
    assert.equal(m.confirmaciones.length, 1);
    assert.equal(m.confirmaciones[0].enlaces.confirmar, `${m.base}/?t=${r.token}&accion=confirmar`);
  } finally { m.cerrar(); }
});

test('confirmar: se marca confirmada y se envía el boletín ya preparado, una sola vez', async () => {
  const m = await montar();
  try {
    const r = (await m.pedir('/api/suscripciones', { metodo: 'POST', cuerpo: { ...ALTA, email: 'b@hospitaldejove.com' } })).datos;
    const t = await trabajo(m, r.trabajo, r.token);
    const c = await m.pedir('/api/suscripcion/confirmar', { metodo: 'POST', cuerpo: {}, cabeceras: { 'x-nuberu-token': r.token } });
    assert.equal(c.status, 200); assert.equal(c.datos.suscripcion.confirmada, true);
    await hasta(() => m.boletines.length === 1);
    assert.equal(m.boletines[0].id, t.boletin.id);
    assert.equal(m.boletines[0].enlaces.base, m.base);
    await m.pedir('/api/suscripcion/confirmar', { metodo: 'POST', cuerpo: {}, cabeceras: { 'x-nuberu-token': r.token } });
    await espera(80);
    assert.equal(m.boletines.length, 1, 'confirmar dos veces no lo reenvía');
    // a partir de aquí, los boletines salen por correo
    const n = (await m.pedir('/api/boletines', { metodo: 'POST', cuerpo: {}, cabeceras: { 'x-nuberu-token': r.token } })).datos;
    await trabajo(m, n.trabajo, r.token);
    assert.equal(m.boletines.length, 2);
  } finally { m.cerrar(); }
});

test('alta repetida sin confirmar: se envía un código a ese correo (al escribirlo, confirma), sin dar el token', async () => {
  const m = await montar();
  try {
    const r = (await m.pedir('/api/suscripciones', { metodo: 'POST', cuerpo: { ...ALTA, email: 'c@hospitaldejove.com' } })).datos;
    await trabajo(m, r.trabajo, r.token);
    const d = await m.pedir('/api/suscripciones', { metodo: 'POST', cuerpo: { ...ALTA, email: 'c@hospitaldejove.com' } });
    assert.equal(d.status, 202); assert.equal(d.datos.token, undefined); assert.match(d.datos.mensaje, /código/i);
    assert.equal(m.codigos.length, 1);
  } finally { m.cerrar(); }
});

test('CONFIRMAR_CORREO=0: el boletín sale directamente por correo', async () => {
  const m = await montar({ CONFIRMAR_CORREO: '0' });
  try {
    const r = (await m.pedir('/api/suscripciones', { metodo: 'POST', cuerpo: { ...ALTA, email: 'd@hospitaldejove.com' } })).datos;
    assert.equal(r.suscripcion.confirmada, true);
    await trabajo(m, r.trabajo, r.token);
    assert.equal(m.boletines.length, 1); assert.equal(m.confirmaciones.length, 0);
  } finally { m.cerrar(); }
});

test('suscripciones anteriores a la confirmación cuentan como confirmadas', async () => {
  const m = await montar();
  try {
    m.almacen.crearSuscripcion({ id: 'viejo', token: 'tokenviejo', email: 'v@hospitaldejove.com', prof: 'med', especialidad: 'Cardiología', temas: [], nivel: 1, activa: true });
    const s = await m.pedir('/api/suscripcion', { cabeceras: { 'x-nuberu-token': 'tokenviejo' } });
    assert.equal(s.datos.suscripcion.confirmada, true);
    const n = (await m.pedir('/api/boletines', { metodo: 'POST', cuerpo: {}, cabeceras: { 'x-nuberu-token': 'tokenviejo' } })).datos;
    await trabajo(m, n.trabajo, 'tokenviejo');
    assert.equal(m.boletines.length, 1);
  } finally { m.cerrar(); }
});

test('correo de confirmación: breve, con el botón y el enlace', () => {
  const enlaces = { base: 'https://n.example', confirmar: 'https://n.example/?t=T&accion=confirmar' };
  const c = componerConfirmacion({ email: 'x@hospitaldejove.com' }, enlaces, {});
  assert.match(c.asunto, /confirma/i);
  assert.ok(c.html.includes('https://n.example/?t=T&amp;accion=confirmar'));
  assert.match(c.texto, /Confirmar: https:\/\/n\.example\/\?t=T&accion=confirmar/);
});
