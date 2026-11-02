// Servidor: API de suscripción, trabajos de generación, enlaces del correo y límites (por HTTP, con motor y correo falsos).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crearApp } from '../../server/app.mjs';
import { crearAlmacen } from '../../server/almacen.mjs';
import { leerConfig } from '../../server/config.mjs';

const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-'));
const enviados = [], accesos = [];
let generados = 0, servidor, base, almacen;
const config = leerConfig({ DATA_DIR: dir, LIMITE_BOLETINES_PERSONA: '3', LIMITE_BOLETINES_DIA: '50', LIMITE_ALTAS_IP: '50', CONFIRMAR_CORREO: '0' });

const boletinFalso = sus => ({ id: `b${++generados}`, creado: new Date().toISOString(), ...sus, items: [{ id: 'pubmed:1', titular: 'T', resumen: 'R', url: 'https://pubmed.ncbi.nlm.nih.gov/1/' }], pregunta: null, modo: 'ia' });

before(async () => {
  almacen = crearAlmacen(path.join(dir, 'nuberu.json'));
  const app = crearApp({
    config, almacen, ia: null,
    crearBoletin: async (sus, { progreso }) => { progreso('buscando'); await new Promise(r => setTimeout(r, 30)); progreso('listo'); return boletinFalso(sus); },
    enviarBoletin: async (boletin, sus, enlaces) => { enviados.push({ boletin, para: sus.email, enlaces }); return { ok: true, simulado: true }; },
    enviarAcceso: async (sus, enlaces) => { accesos.push({ para: sus.email, enlaces }); return { ok: true }; },
    pagina: () => '<!doctype html><title>Nuberu</title>',
  });
  servidor = http.createServer(app).listen(0);
  await new Promise(r => servidor.once('listening', r));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(async () => { servidor.close(); await almacen.guardarYa(); rmSync(dir, { recursive: true, force: true }); });

const pedir = async (ruta, { metodo = 'GET', cuerpo, cabeceras = {} } = {}) => {
  const r = await fetch(base + ruta, { method: metodo, headers: { 'content-type': 'application/json', ...cabeceras }, body: cuerpo === undefined ? undefined : typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), redirect: 'manual' });
  const tipo = r.headers.get('content-type') || '';
  return { status: r.status, cabeceras: r.headers, datos: tipo.includes('json') ? await r.json() : await r.text() };
};
const ALTA = { email: 'Nombre.Apellido@HospitalDeJove.com', consentimiento: true, prof: 'enf', especialidad: 'Enfermería Pediátrica', temas: ['Heridas y úlceras', 'IA en salud'], nivel: 1 };
async function esperarTrabajo(id, t) {
  for (let i = 0; i < 100; i++) { const r = await pedir(`/api/trabajos/${id}?t=${t}`); if (r.datos.estado !== 'en-curso') return r.datos; await new Promise(r => setTimeout(r, 20)); }
  throw new Error('el trabajo no termina');
}
let token;

test('estado: indica que hay servidor y los dominios admitidos', async () => {
  const r = await pedir('/api/estado');
  assert.equal(r.status, 200);
  assert.deepEqual(r.datos.dominios, ['hospitaldejove.com']);
  assert.equal(r.datos.ia, false);
});

test('alta: valida correo corporativo, consentimiento, especialidad, temas y nivel', async () => {
  const casos = [[{ email: 'x@gmail.com' }, /corporativo/], [{ consentimiento: false }, /consentimiento/], [{ especialidad: 'Inventada' }, /especialidad/i],
    [{ prof: 'med' }, /especialidad/i], [{ temas: ['A', 'B'] }, /tema/i], [{ temas: ['Dolor', 'Vacunas', 'Nutrición', 'Urgencias', 'IA en salud', 'Libros'] }, /5 temas/],
    [{ nivel: 7 }, /nivel/i], [{ email: 'no-es-correo' }, /correo/i]];
  for (const [cambio, error] of casos) {
    const r = await pedir('/api/suscripciones', { metodo: 'POST', cuerpo: { ...ALTA, ...cambio } });
    assert.equal(r.status, 400, JSON.stringify(cambio)); assert.match(r.datos.error, error);
  }
  const r = await pedir('/api/suscripciones', { metodo: 'POST', cuerpo: '{roto' });
  assert.equal(r.status, 400);
});

test('alta: guarda, genera el primer boletín en segundo plano y lo envía', async () => {
  const r = await pedir('/api/suscripciones', { metodo: 'POST', cuerpo: ALTA });
  assert.equal(r.status, 201);
  token = r.datos.token;
  assert.match(token, /^[A-Za-z0-9_-]{32,}$/);
  assert.equal(r.datos.suscripcion.email, 'nombre.apellido@hospitaldejove.com');
  const t = await esperarTrabajo(r.datos.trabajo, token);
  assert.equal(t.estado, 'listo');
  assert.equal(t.boletin.especialidad, 'Enfermería Pediátrica');
  assert.deepEqual(t.envio, { ok: true, simulado: true });
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].para, 'nombre.apellido@hospitaldejove.com');
  assert.equal(enviados[0].enlaces.base, base);
  assert.match(enviados[0].enlaces.masComplejo, new RegExp(`^${base}/\\?t=${token}&accion=mas-complejo$`));
  assert.match(enviados[0].enlaces.bajaUnClic, new RegExp(`^${base}/api/baja-un-clic\\?t=${token}$`));
  const s = await pedir(`/api/suscripcion?t=${token}`);
  assert.equal(s.status, 200);
  assert.equal(s.datos.boletin.id, t.boletin.id);
  assert.equal(s.datos.suscripcion.activa, true);
});

test('el trabajo de otra persona no se puede consultar', async () => {
  const r = await pedir('/api/suscripciones', { metodo: 'POST', cuerpo: { ...ALTA, email: 'otra@hospitaldejove.com' } });
  const ajeno = await pedir(`/api/trabajos/${r.datos.trabajo}?t=${token}`);
  assert.equal(ajeno.status, 404);
  await esperarTrabajo(r.datos.trabajo, r.datos.token);
});

test('alta repetida con un correo ya suscrito: no da el token ni cambia nada; envía un enlace de acceso a ese correo', async () => {
  const antes = (await pedir(`/api/suscripcion?t=${token}`)).datos.suscripcion;
  const r = await pedir('/api/suscripciones', { metodo: 'POST', cuerpo: { ...ALTA, nivel: 2 } });
  assert.equal(r.status, 202);
  assert.equal(r.datos.token, undefined);
  assert.equal(r.datos.existente, true);
  assert.match(r.datos.mensaje, /enlace/);
  assert.deepEqual((await pedir(`/api/suscripcion?t=${token}`)).datos.suscripcion, antes, 'nada ha cambiado');
  assert.equal(accesos.length, 1);
  assert.equal(accesos[0].para, 'nombre.apellido@hospitaldejove.com');
  assert.match(accesos[0].enlaces.web, new RegExp(`/\\?t=${token}$`));
});

test('preferencias: cambiar nivel y especialidad (quita temas que ya cubre)', async () => {
  let r = await pedir('/api/suscripcion', { metodo: 'PATCH', cuerpo: { t: token, nivel: 0 } });
  assert.equal(r.status, 200); assert.equal(r.datos.suscripcion.nivel, 0);
  await pedir('/api/suscripcion', { metodo: 'PATCH', cuerpo: { t: token, temas: ['Geriatría y fragilidad', 'Libros'] } });
  r = await pedir('/api/suscripcion', { metodo: 'PATCH', cuerpo: { t: token, prof: 'med', especialidad: 'Geriatría' } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.datos.suscripcion.temas, ['Libros']);
  r = await pedir('/api/suscripcion', { metodo: 'PATCH', cuerpo: { t: token, nivel: 5 } });
  assert.equal(r.status, 400);
});

test('enlaces del correo: abrir la página no cambia nada (los escáneres de correo abren todos los enlaces)', async () => {
  const r = await pedir(`/?t=${token}&accion=baja`);
  assert.equal(r.status, 200);
  assert.match(r.datos, /<title>Nuberu<\/title>/);
  assert.equal(r.cabeceras.get('referrer-policy'), 'no-referrer');
  assert.equal((await pedir(`/api/suscripcion?t=${token}`)).datos.suscripcion.activa, true);
});

test('baja en un clic (RFC 8058) y anulación', async () => {
  let r = await pedir(`/api/baja-un-clic?t=${token}`, { metodo: 'POST', cuerpo: 'List-Unsubscribe=One-Click', cabeceras: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(r.status, 200);
  assert.equal((await pedir(`/api/suscripcion?t=${token}`)).datos.suscripcion.activa, false);
  r = await pedir('/api/suscripcion/motivo', { metodo: 'POST', cuerpo: { t: token, motivo: 'Falta de tiempo' } });
  assert.equal(r.datos.suscripcion.motivo, 'Falta de tiempo');
  r = await pedir('/api/suscripcion/alta', { metodo: 'POST', cuerpo: { t: token } });
  assert.equal(r.datos.suscripcion.activa, true);
  r = await pedir('/api/suscripcion/baja', { metodo: 'POST', cuerpo: { t: token } });
  assert.equal(r.datos.suscripcion.activa, false);
  r = await pedir('/api/boletines', { metodo: 'POST', cuerpo: { t: token } });
  assert.equal(r.status, 409, 'sin suscripción activa no se generan boletines');
  await pedir('/api/suscripcion/alta', { metodo: 'POST', cuerpo: { t: token } });
});

test('token desconocido: 404', async () => {
  assert.equal((await pedir('/api/suscripcion?t=nada')).status, 404);
  assert.equal((await pedir('/api/boletines', { metodo: 'POST', cuerpo: { t: 'nada' } })).status, 404);
});

test('límite de boletines por persona y hora', async () => {
  await (async () => { const r = await pedir('/api/boletines', { metodo: 'POST', cuerpo: { t: token } }); await esperarTrabajo(r.datos.trabajo, token); })();
  // ya lleva 2 generados con este correo (alta + uno más); el límite es 3
  const r1 = await pedir('/api/boletines', { metodo: 'POST', cuerpo: { t: token } });
  assert.equal(r1.status, 202);
  await esperarTrabajo(r1.datos.trabajo, token);
  const r2 = await pedir('/api/boletines', { metodo: 'POST', cuerpo: { t: token } });
  assert.equal(r2.status, 429);
  assert.match(r2.datos.error, /hora/);
});

test('boletín: solo la persona suscrita puede verlo', async () => {
  const { datos } = await pedir(`/api/suscripcion?t=${token}`);
  assert.equal((await pedir(`/api/boletines/${datos.boletin.id}?t=${token}`)).status, 200);
  assert.equal((await pedir(`/api/boletines/${datos.boletin.id}?t=otro`)).status, 404);
});

test('cuerpo demasiado grande: 413', async () => {
  const r = await pedir('/api/suscripciones', { metodo: 'POST', cuerpo: JSON.stringify({ ...ALTA, relleno: 'x'.repeat(40_000) }) });
  assert.equal(r.status, 413);
});

test('los datos sobreviven a un reinicio', async () => {
  await almacen.guardarYa();
  const copia = crearAlmacen(path.join(dir, 'nuberu.json'));
  const s = copia.porToken(token);
  assert.equal(s.email, 'nombre.apellido@hospitaldejove.com');
  assert.ok(JSON.parse(readFileSync(path.join(dir, 'nuberu.json'), 'utf8')).suscripciones);
});

test('salud: responde para el chequeo del alojamiento', async () => {
  const r = await pedir('/salud');
  assert.equal(r.status, 200);
});
