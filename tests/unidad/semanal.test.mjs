// Envío automático de los lunes: se prepara de madrugada (en lote, a mitad de precio) y sale a las 8:00 (hora de Madrid),
// una sola vez por semana y persona, solo a suscripciones activas y confirmadas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crearAlmacen } from '../../server/almacen.mjs';
import { crearSemanal, horaLocal } from '../../server/semanal.mjs';

// noviembre: Madrid = UTC+1. El lunes 9 de noviembre de 2026 es de la semana 2026-W46.
const madrid = (dia, hora, minuto = 0) => new Date(Date.UTC(2026, 10, dia, hora - 1, minuto));

test('hora de Madrid: día de la semana (lunes = 1), hora y minuto', () => {
  assert.deepEqual(horaLocal(madrid(9, 4, 30)), { dia: 1, hora: 4, minuto: 30 });
  assert.deepEqual(horaLocal(madrid(8, 23)), { dia: 7, hora: 23, minuto: 0 });
  assert.deepEqual(horaLocal(new Date('2026-07-06T06:00:00Z')), { dia: 1, hora: 8, minuto: 0 }, 'en verano, UTC+2');
});

function montar({ falloEnvio = () => false } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-s-'));
  const almacen = crearAlmacen(path.join(dir, 'n.json'));
  let reloj = madrid(8, 12), n = 0;
  const preparados = [], generados = [], enviados = [];
  const boletin = (p, marca) => ({ id: `${marca}${++n}`, creado: reloj.toISOString(), ...p, items: [], pregunta: null, modo: 'ia', coste: { usd: 0.01, llamadas: 1, reutilizados: 0 } });
  const alta = (email, extra = {}) => almacen.crearSuscripcion({ id: email, token: `t-${email}`, email, prof: 'med', especialidad: 'Cardiología', temas: [], nivel: 1, activa: true, confirmada: true, ...extra });
  const semanal = crearSemanal({
    almacen, ahora: () => reloj, registro: { warn() {}, error() {}, log() {} },
    preparar: async (perfiles, { limite }) => { preparados.push({ perfiles, limite }); return perfiles.map(p => (p.especialidad === 'Rota' ? null : boletin(p, 'lote'))); },
    generar: async p => { generados.push(p); return boletin(p, 'directo'); },
    enviar: async (b, s) => { if (falloEnvio(s)) return { ok: false, error: 'Resend caído' }; enviados.push({ para: s.email, boletin: b.id }); return { ok: true }; },
  });
  return { almacen, semanal, alta, preparados, generados, enviados, en: f => { reloj = f; }, cerrar: () => rmSync(dir, { recursive: true, force: true }) };
}

test('lunes: a las 4:00 se preparan en lote los boletines de quien toca; a las 8:00 salen, y una sola vez', async () => {
  const m = montar();
  m.alta('a@x'); m.alta('b@x', { nivel: 2, temas: ['Libros'] });
  m.alta('baja@x', { activa: false }); m.alta('sin-confirmar@x', { confirmada: false }); m.alta('ya@x', { ultimaSemana: '2026-W46' });
  m.en(madrid(8, 23, 30)); await m.semanal.comprobar();
  m.en(madrid(9, 3, 59)); await m.semanal.comprobar();
  assert.equal(m.preparados.length, 0, 'el domingo y antes de las 4:00, nada');

  m.en(madrid(9, 4, 0)); await m.semanal.comprobar();
  assert.equal(m.preparados.length, 1);
  assert.deepEqual(m.preparados[0].perfiles.map(p => [p.especialidad, p.nivel, p.temas.join()]), [['Cardiología', 1, ''], ['Cardiología', 2, 'Libros']]);
  assert.equal(+m.preparados[0].limite, +madrid(9, 7, 45), 'el lote tiene hasta las 7:45; lo que falte, en directo');
  assert.equal(m.enviados.length, 0, 'preparado no es enviado');
  const b = m.almacen.boletin(m.almacen.porEmail('a@x').ultimoBoletin);
  assert.equal(b.semana, '2026-W46'); assert.match(b.id, /^lote/);

  m.en(madrid(9, 6, 0)); await m.semanal.comprobar();
  assert.equal(m.preparados.length, 1, 'no se prepara dos veces');

  m.en(madrid(9, 8, 0)); await m.semanal.comprobar();
  assert.deepEqual(m.enviados.map(e => e.para).sort(), ['a@x', 'b@x']);
  assert.ok(m.enviados.every(e => /^lote/.test(e.boletin)));
  assert.equal(m.generados.length, 0, 'todo estaba preparado');
  assert.equal(m.almacen.porEmail('a@x').ultimaSemana, '2026-W46');
  assert.equal(m.almacen.boletin(m.almacen.porEmail('a@x').ultimoBoletin).enviado, true);

  m.en(madrid(9, 9, 0)); await m.semanal.comprobar();
  m.en(madrid(12, 9, 0)); await m.semanal.comprobar();
  assert.equal(m.enviados.length, 2, 'una vez por semana');
  m.en(madrid(16, 8, 1)); await m.semanal.comprobar();
  assert.equal(m.enviados.length, 5, 'y el lunes siguiente, otra (también a quien ya lo tenía la semana anterior)');
  m.cerrar();
});

test('lunes: si alguien cambia sus preferencias tras la preparación, o su boletín no se pudo preparar, se genera en directo al enviar', async () => {
  const m = montar();
  m.alta('a@x'); m.alta('rota@x', { especialidad: 'Rota' });
  m.en(madrid(9, 4, 10)); await m.semanal.comprobar();
  m.almacen.actualizar(m.almacen.porEmail('a@x'), { nivel: 0 });
  m.en(madrid(9, 8, 0)); await m.semanal.comprobar();
  assert.deepEqual(m.generados.map(p => [p.especialidad, p.nivel]).sort(), [['Cardiología', 0], ['Rota', 1]]);
  assert.equal(m.enviados.length, 2);
  assert.ok(m.enviados.every(e => /^directo/.test(e.boletin)));
  m.cerrar();
});

test('lunes: si el servidor estaba parado, el boletín de la semana sale en cuanto vuelve si aún es martes; después, no', async () => {
  const m = montar();
  m.alta('a@x'); m.alta('b@x', { especialidad: 'Urología' });
  m.en(madrid(8, 20, 0)); await m.semanal.comprobar();
  assert.equal(m.enviados.length, 0, 'el domingo no sale el boletín atrasado de la semana anterior');
  m.almacen.actualizar(m.almacen.porEmail('b@x'), { activa: false });
  m.en(madrid(10, 10, 0)); await m.semanal.comprobar();
  assert.equal(m.preparados.length, 0, 'pasada la hora de envío no se prepara en lote: se genera en directo');
  assert.deepEqual(m.enviados.map(e => e.para), ['a@x']);
  m.almacen.actualizar(m.almacen.porEmail('b@x'), { activa: true });
  m.en(madrid(11, 10, 0)); await m.semanal.comprobar();
  assert.deepEqual(m.enviados.map(e => e.para), ['a@x'], 'el miércoles ya no: espera al lunes');
  m.cerrar();
});

test('lunes: quien recibió un boletín esta semana (al darse de alta o confirmar) no recibe otro', async () => {
  const m = montar();
  const s = m.alta('a@x');
  m.almacen.guardarBoletin({ id: 'alta', creado: '', items: [] }, s.id);
  m.almacen.marcarEnviado('alta', '2026-W46');
  m.en(madrid(9, 8, 30)); await m.semanal.comprobar();
  assert.equal(m.enviados.length, 0);
  m.cerrar();
});

test('lunes: si el envío falla se reintenta cada 15 minutos, como mucho 3 veces por semana', async () => {
  let fallos = 0;
  const m = montar({ falloEnvio: () => { fallos++; return true; } });
  m.alta('a@x');
  for (const [h, min] of [[8, 0], [8, 5], [8, 16], [8, 32], [8, 48], [9, 30]]) { m.en(madrid(9, h, min)); await m.semanal.comprobar(); }
  assert.equal(fallos, 3);
  assert.equal(m.almacen.porEmail('a@x').ultimaSemana, undefined);
  assert.equal(m.generados.length, 1, 'el boletín generado se reutiliza en los reintentos');
  m.cerrar();
});

test('lunes: una comprobación no se solapa con otra que sigue en marcha', async () => {
  const m = montar();
  m.alta('a@x');
  m.en(madrid(9, 4, 0));
  await Promise.all([m.semanal.comprobar(), m.semanal.comprobar()]);
  assert.equal(m.preparados.length, 1);
  m.cerrar();
});

test('lunes: si mientras la ronda genera se le envía desde el panel (o se da de baja), la ronda no le repite', async () => {
  const m = montar();
  const a = m.alta('a@x'), b = m.alta('b@x');
  const generar = m.semanal;   // la ronda genera en directo (nada preparado): durante esa espera llega el envío del panel
  m.en(madrid(9, 8, 1));
  const ronda = generar.comprobar();
  m.almacen.actualizar(a, { ultimaSemana: '2026-W46' });   // «Enviar ahora» desde el panel
  m.almacen.actualizar(b, { activa: false });              // baja
  await ronda;
  assert.deepEqual(m.enviados, []);
  m.cerrar();
});
