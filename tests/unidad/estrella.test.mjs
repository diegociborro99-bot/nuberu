// La estrella (p. 5 del proyecto): una por cada semana en la que se abre el boletín (imagen del correo o en la web).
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
import { componerCorreo } from '../../server/boletin/correo.mjs';

test('semana ISO en hora de Madrid', () => {
  assert.equal(semanaISO(new Date('2026-11-02T10:00:00Z')), '2026-W45');
  assert.equal(semanaISO(new Date('2026-11-01T23:30:00Z')), '2026-W45', 'ya es lunes 2 en Madrid');
  assert.equal(semanaISO(new Date('2026-01-01T12:00:00Z')), '2026-W01');
  assert.equal(semanaISO(new Date('2027-01-01T12:00:00Z')), '2026-W53');
});

async function montar() {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-e-'));
  const almacen = crearAlmacen(path.join(dir, 'n.json'));
  const app = crearApp({
    config: leerConfig({ DATA_DIR: dir, CONFIRMAR_CORREO: '0' }), almacen, ia: null, registro: { error() {}, warn() {} },
    crearBoletin: async sus => ({ id: `b${Math.random().toString(36).slice(2)}`, creado: new Date().toISOString(), ...sus, items: [], pregunta: null, modo: 'basico' }),
    enviarBoletin: async () => ({ ok: true }), pagina: () => '<!doctype html>',
  });
  const srv = http.createServer(app).listen(0); await new Promise(r => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const pedir = async (ruta, { metodo = 'GET', cuerpo, cabeceras = {} } = {}) => {
    const r = await fetch(base + ruta, { method: metodo, headers: { 'content-type': 'application/json', ...cabeceras }, body: cuerpo && JSON.stringify(cuerpo) });
    return { status: r.status, tipo: r.headers.get('content-type'), datos: (r.headers.get('content-type') || '').includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  };
  const alta = async email => {
    const r = (await pedir('/api/suscripciones', { metodo: 'POST', cuerpo: { consentimiento: true, prof: 'med', especialidad: 'Cardiología', temas: [], nivel: 1, email } })).datos;
    for (let i = 0; i < 100; i++) { const t = (await pedir(`/api/trabajos/${r.trabajo}`, { cabeceras: { 'x-nuberu-token': r.token } })).datos; if (t.estado !== 'en-curso') return { ...r, boletin: t.boletin }; await new Promise(x => setTimeout(x, 20)); }
  };
  return { pedir, alta, cerrar: () => { srv.close(); rmSync(dir, { recursive: true, force: true }); } };
}
const estrellas = async (m, t) => (await m.pedir('/api/suscripcion', { cabeceras: { 'x-nuberu-token': t } })).datos.suscripcion.estrellas;

test('abrir el correo (su imagen) da la estrella de la semana, una sola vez por semana', async () => {
  const m = await montar();
  try {
    const { token, boletin } = await m.alta('e1@hospitaldejove.com');
    assert.equal(await estrellas(m, token), 0);
    const r = await m.pedir(`/e/${token}/${boletin.id}.gif`);
    assert.equal(r.status, 200); assert.equal(r.tipo, 'image/gif'); assert.ok(r.datos.length > 20);
    assert.equal(await estrellas(m, token), 1);
    await m.pedir(`/e/${token}/${boletin.id}.gif`);
    assert.equal(await estrellas(m, token), 1, 'misma semana: la misma estrella');
    const ajeno = await m.pedir(`/e/inventado/${boletin.id}.gif`);
    assert.equal(ajeno.status, 200, 'la imagen responde igual, sin revelar nada');
  } finally { m.cerrar(); }
});

test('ver el boletín en la web también cuenta; solo el propio', async () => {
  const m = await montar();
  try {
    const a = await m.alta('e2@hospitaldejove.com'), b = await m.alta('e3@hospitaldejove.com');
    const r = await m.pedir(`/api/boletines/${a.boletin.id}/visto`, { metodo: 'POST', cuerpo: {}, cabeceras: { 'x-nuberu-token': a.token } });
    assert.equal(r.status, 200); assert.equal(r.datos.estrellas, 1);
    const ajeno = await m.pedir(`/api/boletines/${a.boletin.id}/visto`, { metodo: 'POST', cuerpo: {}, cabeceras: { 'x-nuberu-token': b.token } });
    assert.equal(ajeno.status, 404);
    assert.equal(await estrellas(m, b.token), 0);
  } finally { m.cerrar(); }
});

const enlaces = { base: 'https://n.example', web: 'https://n.example/?t=T', masComplejo: 'x', masSencillo: 'x', anadirTema: 'x', preferencias: 'x', baja: 'x', pregunta: 'x', bajaUnClic: 'x', apertura: 'https://n.example/e/T/B1.gif' };
const boletin = { id: 'B1', creado: '2026-11-02T08:00:00Z', especialidad: 'Cardiología', temas: [], nivel: 1, modo: 'ia', pregunta: null,
  items: [{ id: 'p:1', grupo: 'especialidad', etiqueta: 'Cardiología', tipo: 'Estudio', fuente: 'PubMed', url: 'https://pubmed.ncbi.nlm.nih.gov/1/', titular: 'T', resumen: 'R', minutos: 2 }] };

test('correo: imagen de apertura e insignia con las estrellas ganadas', () => {
  const sin = componerCorreo(boletin, { email: 'x@y.z', semanas: [] }, enlaces, {});
  assert.ok(sin.html.includes('https://n.example/e/T/B1.gif'));
  assert.doesNotMatch(sin.html, /estrella-blanca/);
  const con = componerCorreo(boletin, { email: 'x@y.z', semanas: ['2026-W44', '2026-W45'] }, enlaces, {});
  assert.match(con.html, /src="https:\/\/n\.example\/correo\/iconos\/estrella-blanca\.png"[^>]*>&nbsp;2</, 'insignia con el icono propio de la estrella');
  assert.match(con.texto, /Estrellas: 2/);
});
