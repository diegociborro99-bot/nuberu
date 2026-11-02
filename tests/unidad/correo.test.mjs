// Correo del boletín: plantilla (como la p. 5 del proyecto), texto plano y envío con Resend o buzón local.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { componerCorreo, componerAcceso, crearEnvio } from '../../server/boletin/correo.mjs';

const base = 'https://nuberu.example.org', t = 'TOKEN123';
const web = `${base}/?t=${t}`;
const enlaces = { base, web, masComplejo: `${web}&accion=mas-complejo`, masSencillo: `${web}&accion=mas-sencillo`, anadirTema: `${web}&accion=anadir-tema`,
  preferencias: `${web}&accion=preferencias`, baja: `${web}&accion=baja`, pregunta: `${web}&accion=pregunta&b=B1`, bajaUnClic: `${base}/api/baja-un-clic?t=${t}` };
const item = (i, extra = {}) => ({ id: `pubmed:${i}`, grupo: i < 5 ? 'especialidad' : 'Heridas y úlceras', etiqueta: i < 5 ? 'Urología' : 'Heridas y úlceras', tipo: 'Revisión',
  fuente: 'PubMed · BMJ', clase: 'revista', url: `https://pubmed.ncbi.nlm.nih.gov/${i}/`, fecha: '2026-10-30', titular: `Titular ${i}`, resumen: `Resumen ${i}.`, minutos: 2, sinIA: false, ...extra });
const boletin = (extra = {}) => ({ id: 'B1', creado: '2026-11-02T08:00:00Z', especialidad: 'Urología', prof: 'enf', temas: ['Heridas y úlceras'], nivel: 1, modo: 'ia',
  items: Array.from({ length: 10 }, (_, i) => item(i)), pregunta: { id: 'pubmed:0', enunciado: '¿Qué se estudió?', opciones: ['A', 'B', 'C'], correcta: 1, explicacion: 'x' }, ...extra });
const sus = { email: 'nombre.apellido@hospitaldejove.com' };

test('plantilla: las 10 noticias con su fuente, los 3 botones, pregunta, transparencia IA y baja', () => {
  const c = componerCorreo(boletin(), sus, enlaces, { hospital: 'Fundación Hospital de Jove' });
  assert.match(c.asunto, /10 novedades/);
  assert.match(c.asunto, /Urología/);
  for (let i = 0; i < 10; i++) { assert.ok(c.html.includes(`Titular ${i}`)); assert.ok(c.html.includes(`https://pubmed.ncbi.nlm.nih.gov/${i}/`)); }
  for (const k of ['masComplejo', 'masSencillo', 'anadirTema', 'pregunta', 'baja', 'preferencias']) assert.ok(c.html.includes(enlaces[k].replace(/&/g, '&amp;')), k);
  assert.match(c.html, /Más complejo[\s\S]*Más sencillo[\s\S]*Añadir tema/);
  assert.match(c.html, /Pregunta relámpago/);
  assert.match(c.html, /generad[oa]s? con (IA|inteligencia artificial)/i);
  assert.match(c.html, /informa, no prescribe/i);
  assert.match(c.html, /Nivel: Chaparrón/);
  assert.match(c.html, /5 de Urología y 5 de tus temas/);
  assert.match(c.html, new RegExp(`${base}/correo/nuberu\\.png`));
  assert.deepEqual(c.cabeceras, { 'List-Unsubscribe': `<${enlaces.bajaUnClic}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });
  // versión de texto
  assert.match(c.texto, /Titular 0[\s\S]*https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/0\//);
  assert.ok(c.texto.includes(enlaces.baja));
});

test('plantilla: escapa el contenido y solo enlaza direcciones http(s)', () => {
  const b = boletin({ items: [item(0, { titular: '<script>alert(1)</script>', resumen: 'a & b <b>', url: 'javascript:alert(1)' })] });
  const c = componerCorreo(b, sus, enlaces, {});
  assert.ok(!c.html.includes('<script>alert(1)</script>'));
  assert.ok(c.html.includes('&lt;script&gt;'));
  assert.ok(!c.html.includes('javascript:'));
});

test('plantilla: sin pregunta no hay recuadro; en plan B se avisa de que son textos de la fuente', () => {
  const c = componerCorreo(boletin({ pregunta: null, modo: 'basico', items: [item(0, { sinIA: true })] }), sus, enlaces, {});
  assert.doesNotMatch(c.html, /Pregunta relámpago/);
  assert.match(c.html, /sin resumir/i);
  assert.match(c.asunto, /1 novedad\b/);
  assert.match(c.html, /<b>1 novedad<\/b> de Urología\./, 'con todo de la especialidad, la frase lleva espacio');
});

test('envío con Resend: remitente, cabeceras de baja e idempotencia', async () => {
  const llamadas = [];
  const fetch = async (url, op) => { llamadas.push({ url, op }); return new Response(JSON.stringify({ id: 're_123' }), { status: 200 }); };
  const enviar = crearEnvio({ resendKey: 're_clave', remitente: 'Nuberu <nuberu@shiftia.es>', fetch });
  const r = await enviar(boletin(), sus, enlaces);
  assert.deepEqual(r, { ok: true, id: 're_123' });
  const { url, op } = llamadas[0];
  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(op.headers.authorization, 'Bearer re_clave');
  assert.equal(op.headers['idempotency-key'], 'boletin-B1');
  const c = JSON.parse(op.body);
  assert.equal(c.from, 'Nuberu <nuberu@shiftia.es>');
  assert.deepEqual(c.to, ['nombre.apellido@hospitaldejove.com']);
  assert.ok(c.subject && c.html && c.text);
  assert.equal(c.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
});

test('envío con Resend: un error se devuelve sin romper el boletín', async () => {
  const fetch = async () => new Response(JSON.stringify({ message: 'The shiftia.es domain is not verified' }), { status: 403 });
  const r = await crearEnvio({ resendKey: 'k', remitente: 'x', fetch })(boletin(), sus, enlaces);
  assert.equal(r.ok, false);
  assert.match(r.error, /not verified/);
});

test('sin clave de Resend: el correo se guarda en un buzón local para revisarlo', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'buzon-'));
  const r = await crearEnvio({ resendKey: null, buzon: dir })(boletin(), sus, enlaces);
  assert.equal(r.ok, true); assert.equal(r.simulado, true);
  const ficheros = readdirSync(dir);
  assert.ok(ficheros.some(f => f.endsWith('.html')));
  assert.match(readFileSync(path.join(dir, ficheros.find(f => f.endsWith('.html'))), 'utf8'), /Titular 0/);
  rmSync(dir, { recursive: true, force: true });
});

test('envío con Resend: reintenta 429 y 5xx respetando retry-after; un 4xx no se reintenta', async () => {
  let n = 0;
  const fetch = async () => (++n < 3 ? new Response('{}', { status: n === 1 ? 429 : 503, headers: { 'retry-after': '0' } }) : new Response(JSON.stringify({ id: 're_9' })));
  assert.deepEqual(await crearEnvio({ resendKey: 'k', remitente: 'x', fetch, espera: 1 })(boletin(), sus, enlaces), { ok: true, id: 're_9' });
  assert.equal(n, 3);
  let m = 0;
  const fetch2 = async () => { m++; return new Response(JSON.stringify({ message: 'Invalid to' }), { status: 422 }); };
  assert.equal((await crearEnvio({ resendKey: 'k', remitente: 'x', fetch: fetch2, espera: 1 })(boletin(), sus, enlaces)).ok, false);
  assert.equal(m, 1);
});

test('envío con Resend: los correos salen de uno en uno', async () => {
  let activos = 0, maximo = 0;
  const fetch = async () => { activos++; maximo = Math.max(maximo, activos); await new Promise(r => setTimeout(r, 20)); activos--; return new Response(JSON.stringify({ id: 'x' })); };
  const enviar = crearEnvio({ resendKey: 'k', remitente: 'x', fetch, espera: 1 });
  await Promise.all([1, 2, 3].map(() => enviar(boletin(), sus, enlaces)));
  assert.equal(maximo, 1);
});

test('enlace de acceso: correo breve con el enlace a las preferencias', async () => {
  const c = componerAcceso(sus, enlaces, {});
  assert.match(c.asunto, /enlace/i);
  assert.ok(c.html.includes(enlaces.preferencias.replace(/&/g, '&amp;')));
  assert.ok(c.texto.includes(enlaces.preferencias));
  const llamadas = [];
  const fetch = async (url, op) => { llamadas.push(JSON.parse(op.body)); return new Response(JSON.stringify({ id: 'a1' })); };
  assert.equal((await crearEnvio({ resendKey: 'k', remitente: 'Nuberu <n@shiftia.es>', fetch }).acceso(sus, enlaces)).ok, true);
  assert.deepEqual(llamadas[0].to, [sus.email]);
});

test('plantilla: el aviso de «sin resumir» depende de las noticias, no del modo', () => {
  const c = componerCorreo(boletin({ modo: 'basico' }), sus, enlaces, {});
  assert.doesNotMatch(c.html, /no ha podido resumir/);
});
