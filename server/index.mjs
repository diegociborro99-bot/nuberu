#!/usr/bin/env node
// Nuberu: servidor de la demo. Construye la página, sirve la API y genera y envía los boletines.
//   npm start                       (variables en README: ANTHROPIC_API_KEY, RESEND_API_KEY, NUBERU_URL, DATA_DIR…)
//   npm run demo                    (modo pruebas: fuentes de muestra e IA simulada, sin red ni claves)
import http from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { construir } from '../scripts/build.mjs';
import { leerConfig, RAIZ } from './config.mjs';
import { crearAlmacen } from './almacen.mjs';
import { crearApp } from './app.mjs';
import { ICONOS_CORREO } from './iconos.mjs';
import { crearIA } from './boletin/ia.mjs';
import { generarBoletin } from './boletin/generar.mjs';
import { crearEnvio } from './boletin/correo.mjs';
import { crearLote } from './boletin/lote.mjs';
import { crearSemanal } from './semanal.mjs';
import { enlaces } from './enlaces.mjs';
import { crearAgenda } from './boletin/fechas.mjs';
import { crearTextoCompleto } from './boletin/textocompleto.mjs';

const config = leerConfig();
const pruebas = process.env.NUBERU_PRUEBAS === '1' || process.argv.includes('--pruebas');
const almacen = crearAlmacen(path.join(config.dataDir, 'nuberu.json'));
let ia, fuentes;
if (pruebas) ({ ia, fuentes } = (await import('./pruebas.mjs')).modoPruebas());
else {
  const [catalogo, { buscarPubmed }, { leerFeed }] = await Promise.all([import('./boletin/catalogo.mjs'), import('./boletin/pubmed.mjs'), import('./boletin/rss.mjs')]);
  // cada llamada a la IA anota su gasto en el contador del día (panel /admin)
  ia = crearIA({ contador: g => almacen.registrarGasto(g) }); fuentes = { catalogo, buscarPubmed, leerFeed };
}

const { index: html, ponencia } = await construir({ silencioso: true });
// fechas para ti: se buscan por grupo (especialidad y temas) a la vez que se genera el boletín; si tardan, saldrán en el siguiente
const agenda = crearAgenda({ almacen, ia });
// texto completo en abierto (Europe PMC) para los resúmenes Tormenta de PubMed; en modo pruebas, sin red
const textoCompleto = pruebas ? null : crearTextoCompleto({ cache: almacen.resumenes });
const espera = ms => new Promise(r => setTimeout(r, ms).unref());
const generar = async (perfil, { esperaFechas = 20_000, ...opciones } = {}) => {
  const listas = agenda.asegurar(perfil);
  const b = await generarBoletin(perfil, { ia, fuentes, cache: almacen.resumenes, textoCompleto, ...opciones });
  await Promise.race([listas, espera(esperaFechas)]);
  return { ...b, fechas: agenda.para(perfil) };
};
const enviarBoletin = crearEnvio({ resendKey: pruebas ? null : config.resendKey, remitente: config.remitente, buzon: path.join(config.dataDir, 'correos'), hospital: config.hospital });
if (!config.urlPublica && !pruebas) console.warn('Aviso: sin NUBERU_URL, los correos solo se envían si la página se abre desde localhost o la red local.');
const app = crearApp({
  config, almacen, ia, agenda,
  crearBoletin: (sus, { progreso }) => generar(sus, { progreso }),
  enviarBoletin, enviarCodigo: enviarBoletin.codigo, enviarConfirmacion: enviarBoletin.confirmacion,
  pagina: () => html, paginaPonencia: ponencia ? () => ponencia : null,   // sin bloque «ponencia» en la configuración, /ponencia da 404
  png: readFileSync(path.join(RAIZ, 'src', 'assets', 'nuberu-correo.png')),
  iconos: Object.fromEntries(Object.keys(ICONOS_CORREO).map(n => [n, readFileSync(path.join(RAIZ, 'src', 'assets', 'iconos', `${n}.png`))])),
});

// envío de los lunes: preparación de madrugada en lote (mitad de precio) y salida a las 8:00. En modo pruebas, solo si se pide.
const semanalActivo = config.semanal.activo && (!pruebas || process.env.NUBERU_ENVIO_SEMANAL === '1');
let pararSemanal = () => {};
if (semanalActivo && config.urlPublica) {
  const semanal = crearSemanal({
    almacen, horaPreparar: config.semanal.horaPreparar, horaEnvio: config.semanal.horaEnvio,
    preparar: async (perfiles, { limite }) => {
      // primero, las fechas de los grupos que toque renovar (como mucho hasta media hora antes de la hora límite)
      await Promise.race([Promise.all(perfiles.map(p => agenda.asegurar(p))), espera(Math.max(0, +limite - Date.now() - 30 * 60e3))]);
      const iaLote = ia?.conLote ? ia.conLote(crearLote({ cliente: ia.cliente, limite })) : ia;
      return Promise.all(perfiles.map(p => generar(p, { ia: iaLote }).catch(e => { console.error(`Preparación del boletín semanal: ${e.message}`); return null; })));
    },
    generar: p => generar(p),
    enviar: (b, s) => enviarBoletin(b, s, enlaces(config.urlPublica, s.token, b.id)),
  });
  pararSemanal = semanal.iniciar();
} else if (semanalActivo) console.warn('Aviso: sin NUBERU_URL no hay envío automático de los lunes (los enlaces del correo no tendrían dirección).');
if (config.adminCorta) console.warn('Aviso: NUBERU_ADMIN_CONTRASENA tiene menos de 8 caracteres; el panel de gasto queda desactivado.');

const servidor = http.createServer(app).listen(config.puerto, config.host, () => {
  console.log(`Nuberu en http://${config.host}:${config.puerto}${pruebas ? ' · MODO PRUEBAS' : ''}`);
  console.log(`  IA: ${ia?.modelos ? `sí (ligero ${ia.modelos.ligero} · intermedio ${ia.modelos.intermedio} · potente ${ia.modelos.potente})` : ia ? 'simulada' : 'no (plan B: textos de las fuentes sin resumir)'} · correo: ${config.resendKey && !pruebas ? `Resend (${config.remitente})` : `buzón local en ${path.join(config.dataDir, 'correos')}`}`);
  if (ponencia) console.log(`  portada: la demo de la ponencia · web de alta: http://${config.host}:${config.puerto}/alta`);
  console.log(`  enlaces: ${config.urlPublica || 'según la dirección de cada petición (defina NUBERU_URL en producción)'} · datos: ${config.dataDir}`);
  console.log(`  envío de los lunes: ${semanalActivo && config.urlPublica ? `sí (preparación a las ${config.semanal.horaPreparar}:00, envío a las ${config.semanal.horaEnvio}:00, hora de Madrid)` : 'no'} · panel de gasto: ${config.admin ? `/admin (usuario ${config.admin.usuario})` : 'no (defina NUBERU_ADMIN_CONTRASENA)'}`);
});
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => { pararSemanal(); servidor.close(); await almacen.guardarYa(); process.exit(0); });
