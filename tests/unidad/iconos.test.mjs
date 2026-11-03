// Iconos propios de Nuberu, nada de emojis: ni en el correo (HTML y texto), ni en la web, ni en el panel, ni en la
// página del voto. El correo los lleva en PNG servidos por Nuberu; el resto, en SVG en línea.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearApp } from '../../server/app.mjs';
import { crearAlmacen } from '../../server/almacen.mjs';
import { leerConfig } from '../../server/config.mjs';
import { componerCorreo } from '../../server/boletin/correo.mjs';
import { enlaces } from '../../server/enlaces.mjs';
import { paginaVoto } from '../../server/voto.mjs';
import { paginaAdmin } from '../../server/admin.mjs';
import { EMOJI, ICONOS_CORREO } from '../../server/iconos.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sinEmojis = (texto, donde) => { const m = texto.match(new RegExp(EMOJI.source, 'gu')); assert.equal(m, null, `${donde}: ${[...new Set(m || [])].join(' ')}`); };

const item = (k, extra = {}) => ({ id: `p:${k}`, grupo: k % 2 ? 'Turnos y sueño' : 'especialidad', etiqueta: k % 2 ? 'Turnos y sueño' : 'Cardiología', tipo: 'Estudio', fuente: 'PubMed', clase: 'revista',
  url: `https://pubmed.ncbi.nlm.nih.gov/${k}/`, titular: `Titular ${k}`, resumen: 'Resumen.', minutos: 2, nivel: 2, ...extra });
const boletin = { id: 'B1', creado: '2026-11-09T07:00:00Z', especialidad: 'Cardiología', prof: 'med', temas: ['Turnos y sueño'], nivel: 2, modo: 'ia',
  pregunta: { id: 'p:0', enunciado: '¿Qué?', opciones: ['a', 'b'], correcta: 0, explicacion: 'x' },
  items: [item(0, { textoCompleto: true }), item(1, { nivel: 1, bajado: true }), item(2, { sinIA: true })],
  fechas: [{ id: 'aaaaaaaaaaaa', grupo: 'esp:Cardiología', titulo: 'Congreso', tipo: 'congreso', inicio: '2027-05-12', fin: '', lugar: 'Gijón', url: 'https://ejemplo.org/', porQue: 'Por algo.' }] };

test('correo: sin emojis (HTML y texto) y con los iconos propios servidos por Nuberu', () => {
  const c = componerCorreo(boletin, { email: 'a@b.c', semanas: ['2026-W44'] }, enlaces('https://nuberu.test', 'tok', 'B1'), { hospital: 'Hospital' });
  sinEmojis(c.html, 'HTML del correo'); sinEmojis(c.texto, 'texto del correo'); sinEmojis(c.asunto, 'asunto');
  for (const n of Object.keys(ICONOS_CORREO)) assert.ok(c.html.includes(`src="https://nuberu.test/correo/iconos/${n}.png"`), `icono ${n}`);
  assert.match(c.html, /alt=""[^>]*>&nbsp;Pregunta relámpago/, 'los iconos son decorativos: el texto va al lado');
  // sin dirección pública no hay imágenes rotas: el texto queda solo
  const sinBase = componerCorreo(boletin, { email: 'a@b.c', semanas: ['2026-W44'] }, { ...enlaces('https://nuberu.test', 'tok', 'B1'), base: '' }, {});
  assert.doesNotMatch(sinBase.html, /correo\/iconos/); sinEmojis(sinBase.html, 'correo sin dirección');
  assert.match(sinBase.html, />Estrellas: 1</);
});

test('página del voto y panel de administración: sin emojis, con SVG propios', () => {
  const v = paginaVoto(), a = paginaAdmin();
  sinEmojis(v, 'página del voto'); sinEmojis(a, 'panel');
  assert.match(v, /<div class="icono" id="icono"><svg /);
  assert.match(v, /ICONOS = \{"duda":"\\u003csvg/, 'los SVG van escapados dentro del script');
  assert.match(a, /si":"\\u003csvg/);
});

test('web: sin emojis ni flechas de texto en el código de la interfaz', () => {
  for (const f of ['src/index.html', 'src/js/app.js', 'src/js/servidor.js', 'src/styles.css']) sinEmojis(readFileSync(path.join(RAIZ, f), 'utf8'), f);
});

test('servidor: sirve los PNG de los iconos del correo, solo los de la lista', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-i-'));
  const iconos = Object.fromEntries(Object.keys(ICONOS_CORREO).map(n => [n, readFileSync(path.join(RAIZ, 'src', 'assets', 'iconos', `${n}.png`))]));
  assert.deepEqual(readdirSync(path.join(RAIZ, 'src', 'assets', 'iconos')).filter(f => f.endsWith('.png')).sort(), Object.keys(ICONOS_CORREO).map(n => `${n}.png`).sort(), 'un PNG por icono');
  const app = crearApp({ config: leerConfig({ DATA_DIR: dir }), almacen: crearAlmacen(path.join(dir, 'n.json')), ia: null, registro: { error() {}, warn() {} },
    crearBoletin: async () => ({}), enviarBoletin: async () => ({ ok: true }), pagina: () => '<!doctype html>', iconos });
  const srv = http.createServer(app).listen(0); await new Promise(r => srv.once('listening', r));
  try {
    const base = `http://127.0.0.1:${srv.address().port}`;
    const r = await fetch(`${base}/correo/iconos/pulgar-arriba.png`);
    assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), iconos['pulgar-arriba']);
    for (const ruta of ['/correo/iconos/otro.png', '/correo/iconos/..%2Fnuberu.png', '/correo/iconos/constructor.png']) assert.notEqual((await fetch(base + ruta)).status, 200, ruta);
  } finally { srv.close(); }
});
