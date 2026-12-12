// Demo de la ponencia: el build genera dist/ponencia.html autocontenido con los datos del evento, y el servidor la sirve en /ponencia.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { construir } from '../../scripts/build.mjs';
import { crearApp } from '../../server/app.mjs';
import { crearAlmacen } from '../../server/almacen.mjs';
import { leerConfig } from '../../server/config.mjs';

const centro = JSON.parse(readFileSync('nuberu.config.json', 'utf8'));

test('build: genera la página de la alta y la de la ponencia, cada una en su archivo', async () => {
  const { index, ponencia } = await construir({ silencioso: true });
  assert.equal(readFileSync('dist/index.html', 'utf8'), index);
  assert.equal(readFileSync('dist/ponencia.html', 'utf8'), ponencia);
  assert.match(index, /id="p-email"/);
  assert.doesNotMatch(index, /data-cap=/);
  // la web de alta solo lleva su configuración, no los datos de la ponencia
  for (const t of [centro.ponencia.evento, centro.ponencia.ponente]) assert.ok(!index.includes(t), `la web de alta incluye «${t}»`);
});

test('build: sin bloque «ponencia» en la configuración, solo la web de alta (y fuera la ponencia vieja de dist)', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-build-'));
  try {
    writeFileSync(path.join(dir, 'ponencia.html'), 'de otra configuración');
    const { ponencia: _, ...sinPonencia } = centro;
    const r = await construir({ silencioso: true, config: sinPonencia, salida: dir });
    assert.equal(r.ponencia, null);
    assert.match(r.index, /id="p-email"/);
    assert.equal(readFileSync(path.join(dir, 'index.html'), 'utf8'), r.index);
    assert.ok(!existsSync(path.join(dir, 'ponencia.html')), 'queda una ponencia vieja en la salida');
    // con el bloque, el evento sigue siendo obligatorio
    await assert.rejects(construir({ silencioso: true, config: { ...centro, ponencia: { ponente: 'X' } }, salida: dir }), /ponencia\.evento/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('build para GitHub Pages (--pages): la demo es la portada y la web de alta pasa a alta.html', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-pages-'));
  const leerDe = f => readFileSync(path.join(dir, f), 'utf8');
  try {
    const r = await construir({ silencioso: true, pages: true, salida: dir });
    assert.match(leerDe('index.html'), /data-cap="1"/);
    assert.equal(leerDe('ponencia.html'), leerDe('index.html'), 'la dirección antigua de la demo sigue funcionando');
    assert.equal(leerDe('alta.html'), r.index);
    assert.match(leerDe('index.html'), /"alta":"alta\.html"/, 'la demo sabe dónde está la web de alta');
    // sin --pages, como siempre: la web de alta en la portada, y fuera el alta.html de antes
    const normal = await construir({ silencioso: true, salida: dir });
    assert.match(leerDe('index.html'), /id="p-email"/);
    assert.ok(!existsSync(path.join(dir, 'alta.html')));
    assert.doesNotMatch(normal.ponencia, /"alta":/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('ponencia: evento, ponente y hospital de nuberu.config.json, y los 11 capítulos', async () => {
  const { ponencia } = await construir({ silencioso: true });
  assert.ok(centro.ponencia?.evento, 'nuberu.config.json: falta ponencia.evento');
  for (const t of [centro.ponencia.evento, centro.ponencia.ponente, centro.ponencia.cargo, centro.hospital]) assert.ok(ponencia.includes(t), `falta «${t}»`);
  assert.match(ponencia, /<title>Nuberu · Jornada Técnica Pasqal 2026<\/title>/);
  assert.equal(ponencia.match(/<section class="cap[^"]*" data-cap="/g)?.length, 11);
  assert.doesNotMatch(ponencia, /\{\{\w+\}\}/, 'marcadores sin sustituir');
});

test('ponencia: autocontenida (sin conexión), con las fuentes, el QR y los catálogos en línea', async () => {
  const { ponencia } = await construir({ silencioso: true });
  assert.doesNotMatch(ponencia, /<link[^>]+rel="stylesheet"/);
  assert.doesNotMatch(ponencia, /<script[^>]+src=/);
  assert.doesNotMatch(ponencia, /src="https?:/, 'sin recursos externos');
  assert.doesNotMatch(ponencia, /<link[^>]+href="https?:/, 'sin hojas ni fuentes externas');
  assert.match(ponencia, /@font-face\{font-family:'Poppins'/);
  assert.match(ponencia, /qrcode-generator/);
  assert.match(ponencia, /Laboratorio clínico/);   // catálogo de especialidades (datos.js)
});

test('servidor: con la demo de la ponencia, la portada es la demo y la web de alta está en /alta; sin ella, como siempre', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-ponencia-'));
  const config = leerConfig({ DATA_DIR: dir });
  const almacen = crearAlmacen(path.join(dir, 'nuberu.json'));
  const base = { config, almacen, ia: null, crearBoletin: async () => ({}), enviarBoletin: async () => ({ ok: true }), pagina: () => '<!doctype html><title>Alta</title>' };
  const abrir = async app => { const s = http.createServer(app).listen(0); await new Promise(r => s.once('listening', r)); return s; };
  const con = await abrir(crearApp({ ...base, paginaPonencia: () => '<!doctype html><title>Ponencia</title>' }));
  const sin = await abrir(crearApp(base));
  try {
    for (const ruta of ['/ponencia', '/ponencia.html', '/ponencia/']) {
      const r = await fetch(`http://127.0.0.1:${con.address().port}${ruta}`);
      assert.equal(r.status, 200, ruta);
      assert.match(r.headers.get('content-type'), /text\/html/);
      assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
      assert.equal(await r.text(), '<!doctype html><title>Ponencia</title>');
    }
    assert.equal((await fetch(`http://127.0.0.1:${sin.address().port}/ponencia`)).status, 404);
    const pedirA = (s, ruta) => fetch(`http://127.0.0.1:${s.address().port}${ruta}`, { redirect: 'manual' });
    // con la demo, la portada es la demo (sin pedir correo); ?dia y ?noche son de las dos páginas
    for (const ruta of ['/', '/index.html', '/?noche']) {
      const r = await pedirA(con, ruta);
      assert.equal(r.status, 200, ruta);
      assert.equal(await r.text(), '<!doctype html><title>Ponencia</title>', ruta);
      assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    }
    // la web de alta, en /alta; la ponencia la enseña dentro de un móvil (modo ensayo): solo puede enmarcarla el propio sitio
    for (const ruta of ['/alta', '/alta/', '/alta.html', '/alta?ensayo&dia']) {
      const r = await pedirA(con, ruta);
      assert.equal(r.status, 200, ruta);
      assert.equal(await r.text(), '<!doctype html><title>Alta</title>', ruta);
      assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'self'/);
    }
    // los enlaces de los correos (ya enviados o nuevos) y del ensayo van a la portada con ?t= o ?ensayo: siguen llevando al alta
    for (const q of ['?t=abc&accion=baja', '?t=abc', '?ensayo&dia']) {
      const r = await pedirA(con, `/${q}`);
      assert.equal(r.status, 302, q);
      assert.equal(r.headers.get('location'), `/alta${q}`);
    }
    // sin la demo, como siempre: la web de alta en la portada (y también en /alta)
    for (const ruta of ['/', '/?t=abc&accion=baja', '/alta']) {
      const r = await pedirA(sin, ruta);
      assert.equal(r.status, 200, ruta);
      assert.equal(await r.text(), '<!doctype html><title>Alta</title>', ruta);
    }
  } finally { con.close(); sin.close(); await almacen.guardarYa(); rmSync(dir, { recursive: true, force: true }); }
});
