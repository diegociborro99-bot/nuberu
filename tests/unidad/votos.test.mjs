// «¿Te ha servido?» (Sí / No) en cada noticia: desde el correo (enlace a una página mínima que anota el voto con
// JavaScript, para que los analizadores de enlaces del correo corporativo no voten solos) y desde la web.
// En el panel de administración, las valoraciones agregadas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crearApp } from '../../server/app.mjs';
import { crearAlmacen } from '../../server/almacen.mjs';
import { leerConfig } from '../../server/config.mjs';
import { componerCorreo } from '../../server/boletin/correo.mjs';
import { enlaces } from '../../server/enlaces.mjs';
import { informeValoraciones } from '../../server/costes.mjs';

const item = (id, extra = {}) => ({ id, grupo: 'especialidad', etiqueta: 'Cardiología', tipo: 'Estudio', fuente: 'PubMed · Rev Esp Cardiol', clase: 'revista', url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`, fecha: '2026-11-01', idioma: 'en', titular: `Titular ${id}`, resumen: 'R', minutos: 2, sinIA: false, nivel: 1, bajado: false, ...extra });
const boletin = (id, extra = {}) => ({ id, creado: new Date().toISOString(), especialidad: 'Cardiología', prof: 'med', temas: [], nivel: 1, modo: 'ia', pregunta: null, fuentes: [], items: [item('1'), item('2', { fuente: 'AEMPS', grupo: 'Vacunas' })], ...extra });

async function montar(env = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-v-'));
  const almacen = crearAlmacen(path.join(dir, 'n.json'));
  const app = crearApp({ config: leerConfig({ DATA_DIR: dir, NUBERU_URL: 'https://nuberu.test', ...env }), almacen, ia: null, registro: { error() {}, warn() {} },
    crearBoletin: async () => ({}), enviarBoletin: async () => ({ ok: true }), pagina: () => '<!doctype html>' });
  const srv = http.createServer(app).listen(0); await new Promise(r => srv.once('listening', r)); srv.unref();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const pedir = async (ruta, { metodo = 'GET', cuerpo, cabeceras = {} } = {}) => {
    const r = await fetch(base + ruta, { method: metodo, headers: { 'content-type': 'application/json', ...cabeceras }, body: cuerpo && JSON.stringify(cuerpo) });
    const tipo = r.headers.get('content-type') || '';
    return { status: r.status, tipo, cabeceras: r.headers, datos: tipo.includes('json') ? await r.json() : await r.text() };
  };
  const alta = (email, extra = {}) => { const s = almacen.crearSuscripcion({ id: email, token: `tok-${email}`, email, prof: 'med', especialidad: 'Cardiología', temas: [], nivel: 1, activa: true, confirmada: true, ...extra }); return s; };
  return { almacen, pedir, alta, cerrar: () => { srv.close(); rmSync(dir, { recursive: true, force: true }); } };
}

test('votar: quien recibió el boletín puede decir si cada noticia le ha servido; vale el último voto', async () => {
  const m = await montar();
  const s = m.alta('a@hospitaldejove.com');
  m.almacen.guardarBoletin(boletin('b1'), s.id);
  const votar = (cuerpo, t = s.token) => m.pedir('/api/boletines/b1/voto', { metodo: 'POST', cuerpo, cabeceras: { 'x-nuberu-token': t } });
  assert.equal((await votar({ n: 0, v: 1 })).status, 200);
  assert.equal((await votar({ n: 1, v: -1 })).status, 200);
  assert.equal((await votar({ n: 1, v: 1 })).status, 200);
  assert.deepEqual(m.almacen.boletin('b1').items.map(i => i.voto), [1, 1]);
  for (const mal of [{ n: 2, v: 1 }, { n: -1, v: 1 }, { n: 0, v: 2 }, { n: '0', v: 1 }, { n: 0 }]) assert.equal((await votar(mal)).status, 400, JSON.stringify(mal));
  const otra = m.alta('b@hospitaldejove.com');
  assert.equal((await votar({ n: 0, v: -1 }, otra.token)).status, 404, 'el boletín de otra persona, no');
  assert.equal((await m.pedir('/api/boletines/b1/voto', { metodo: 'POST', cuerpo: { n: 0, v: 1 } })).status, 404, 'sin token, no');
  m.cerrar();
});

test('página de voto del correo: abrirla no vota (la carga un analizador de enlaces); el voto sale al tocar el botón', async () => {
  const m = await montar();
  const s = m.alta('a@hospitaldejove.com');
  m.almacen.guardarBoletin(boletin('b1'), s.id);
  const r = await m.pedir(`/voto?t=${s.token}&b=b1&n=0&v=1`);
  assert.equal(r.status, 200); assert.match(r.tipo, /text\/html/);
  assert.match(r.cabeceras.get('cache-control'), /no-store/);
  assert.match(r.datos, /\/api\/boletines\//); assert.match(r.datos, /x-nuberu-token/);
  assert.doesNotMatch(r.datos, new RegExp(s.token), 'el token no se escribe en la página: lo lee el JavaScript de la dirección');
  assert.equal(m.almacen.boletin('b1').items[0].voto, undefined, 'abrirla no vota');
  // el POST solo sale de un clic: no hay petición al cargar
  const guion = r.datos.slice(r.datos.indexOf('<script>'));
  assert.ok(guion.indexOf('fetch(') > guion.indexOf("addEventListener('click'"), 'el voto se manda dentro del clic');
  m.cerrar();
});

test('correo: cada noticia lleva «¿Te ha servido?» con los dos enlaces a su voto', () => {
  const e = enlaces('https://nuberu.test', 'tok', 'b1');
  const c = componerCorreo(boletin('b1'), { email: 'a@b.c' }, e, {});
  assert.match(c.html, /¿Te ha servido\?/);
  for (const [n, v] of [[0, 1], [0, -1], [1, 1], [1, -1]]) assert.ok(c.html.includes(`https://nuberu.test/voto?t=tok&amp;b=b1&amp;n=${n}&amp;v=${v}`), `${n} ${v}`);
  const sin = componerCorreo(boletin('b1'), { email: 'a@b.c' }, { ...e, voto: undefined }, {});
  assert.doesNotMatch(sin.html, /¿Te ha servido\?/, 'sin enlaces de voto (vista previa), sin botones');
});

test('valoraciones: totales, % útil y por fuente, nivel y grupo, de los últimos 30 días', () => {
  const hace = d => new Date(Date.now() - d * 864e5).toISOString();
  const bs = [
    boletin('a', { creado: hace(1), nivel: 2, items: [item('1', { voto: 1, nivel: 2 }), item('2', { fuente: 'AEMPS', grupo: 'Vacunas', voto: -1, nivel: 2 }), item('3', { nivel: 2 })] }),
    boletin('b', { creado: hace(3), items: [item('4', { voto: 1 }), item('5', { fuente: 'AEMPS', grupo: 'Vacunas', voto: 1 })] }),
    boletin('c', { creado: hace(45), items: [item('6', { voto: -1 })] }),
  ];
  const r = informeValoraciones(bs, { dias: 30 });
  assert.deepEqual([r.utiles, r.noUtiles, r.porcentaje], [3, 1, 75]);
  assert.deepEqual(r.porFuente.find(f => f.fuente === 'AEMPS'), { fuente: 'AEMPS', utiles: 1, noUtiles: 1, porcentaje: 50 });
  assert.deepEqual(r.porFuente.find(f => f.fuente === 'PubMed'), { fuente: 'PubMed', utiles: 2, noUtiles: 0, porcentaje: 100 });
  assert.deepEqual(r.porNivel, { Orbayu: { utiles: 0, noUtiles: 0 }, Chaparrón: { utiles: 2, noUtiles: 0 }, Tormenta: { utiles: 1, noUtiles: 1 } });
  assert.deepEqual(r.porGrupo, { especialidad: { utiles: 2, noUtiles: 0 }, temas: { utiles: 1, noUtiles: 1 } });
  assert.equal(informeValoraciones([], {}).porcentaje, null);
});

test('panel: las valoraciones van en el informe del administrador', async () => {
  const m = await montar({ NUBERU_ADMIN_USUARIO: 'admin', NUBERU_ADMIN_CONTRASENA: 'Prueba-123' });
  const s = m.alta('a@hospitaldejove.com');
  m.almacen.guardarBoletin(boletin('b1'), s.id);
  await m.pedir('/api/boletines/b1/voto', { metodo: 'POST', cuerpo: { n: 0, v: 1 }, cabeceras: { 'x-nuberu-token': s.token } });
  const { token } = (await m.pedir('/api/admin/sesion', { metodo: 'POST', cuerpo: { usuario: 'admin', contrasena: 'Prueba-123' } })).datos;
  const r = await m.pedir('/api/admin/costes', { cabeceras: { authorization: `Bearer ${token}` } });
  assert.equal(r.datos.valoraciones.utiles, 1);
  m.cerrar();
});

test('correo: si en Tormenta alguna noticia baja a Chaparrón, se dice arriba y en la noticia; y se avisa del texto completo', () => {
  const e = enlaces('https://nuberu.test', 'tok', 'b1');
  const b = boletin('b1', { nivel: 2, items: [item('1', { nivel: 2, textoCompleto: true }), item('2', { nivel: 1, bajado: true })] });
  const c = componerCorreo(b, { email: 'a@b.c' }, e, {});
  assert.match(c.html, /Esta semana, 1 noticia va a nivel Chaparrón: sus fuentes no daban para Tormenta/);
  assert.match(c.html, /Esta, a nivel Chaparrón: la fuente no da para más/);
  assert.match(c.html, /Resumida con el artículo completo en acceso abierto/);
  assert.match(c.texto, /nivel Chaparrón\] Titular 2/);
  const normal = componerCorreo(boletin('b1'), { email: 'a@b.c' }, e, {});
  assert.doesNotMatch(normal.html, /no da para más|no daban para/);
});

test('panel: los votos de correos sin confirmar no cuentan (sin buzón del hospital no hay votos); al confirmar, sí', async () => {
  const m = await montar({ NUBERU_ADMIN_USUARIO: 'admin', NUBERU_ADMIN_CONTRASENA: 'Prueba-123' });
  const s = m.alta('sin@hospitaldejove.com', { confirmada: false });
  m.almacen.guardarBoletin(boletin('b9'), s.id);
  const r = await m.pedir('/api/boletines/b9/voto', { metodo: 'POST', cuerpo: { n: 0, v: -1 }, cabeceras: { 'x-nuberu-token': s.token } });
  assert.equal(r.status, 200, 'se guarda: en la demo se vota antes de abrir el correo');
  const { token } = (await m.pedir('/api/admin/sesion', { metodo: 'POST', cuerpo: { usuario: 'admin', contrasena: 'Prueba-123' } })).datos;
  const informe = async () => (await m.pedir('/api/admin/costes', { cabeceras: { authorization: `Bearer ${token}` } })).datos.valoraciones;
  assert.equal((await informe()).noUtiles, 0, 'sin confirmar, no cuenta');
  m.almacen.actualizar(s, { confirmada: true });
  assert.equal((await informe()).noUtiles, 1, 'confirmado, cuenta');
  m.cerrar();
});
