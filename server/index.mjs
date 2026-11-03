#!/usr/bin/env node
// Nuberu: servidor de la demo. Construye la página, sirve la API y genera y envía los boletines.
//   npm start                       (variables en README: ANTHROPIC_API_KEY, RESEND_API_KEY, NUBERU_URL, DATA_DIR…)
//   npm run demo                    (modo pruebas: fuentes de muestra e IA simulada, sin red ni claves)
import http from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { build } from '../scripts/build.mjs';
import { leerConfig, RAIZ } from './config.mjs';
import { crearAlmacen } from './almacen.mjs';
import { crearApp } from './app.mjs';
import { crearIA } from './boletin/ia.mjs';
import { generarBoletin } from './boletin/generar.mjs';
import { crearEnvio } from './boletin/correo.mjs';
import { crearLote } from './boletin/lote.mjs';
import { crearSemanal } from './semanal.mjs';
import { enlaces } from './enlaces.mjs';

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

const html = await build({ silencioso: true });
const generar = (perfil, opciones = {}) => generarBoletin(perfil, { ia, fuentes, cache: almacen.resumenes, ...opciones });
const enviarBoletin = crearEnvio({ resendKey: pruebas ? null : config.resendKey, remitente: config.remitente, buzon: path.join(config.dataDir, 'correos'), hospital: config.hospital });
if (!config.urlPublica && !pruebas) console.warn('Aviso: sin NUBERU_URL, los correos solo se envían si la página se abre desde localhost o la red local.');
const app = crearApp({
  config, almacen, ia,
  crearBoletin: (sus, { progreso }) => generar(sus, { progreso }),
  enviarBoletin, enviarAcceso: enviarBoletin.acceso, enviarConfirmacion: enviarBoletin.confirmacion,
  pagina: () => html,
  png: readFileSync(path.join(RAIZ, 'src', 'assets', 'nuberu-correo.png')),
});

// envío de los lunes: preparación de madrugada en lote (mitad de precio) y salida a las 8:00. En modo pruebas, solo si se pide.
const semanalActivo = config.semanal.activo && (!pruebas || process.env.NUBERU_ENVIO_SEMANAL === '1');
let pararSemanal = () => {};
if (semanalActivo && config.urlPublica) {
  const semanal = crearSemanal({
    almacen, horaPreparar: config.semanal.horaPreparar, horaEnvio: config.semanal.horaEnvio,
    preparar: (perfiles, { limite }) => {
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
  console.log(`  enlaces: ${config.urlPublica || 'según la dirección de cada petición (defina NUBERU_URL en producción)'} · datos: ${config.dataDir}`);
  console.log(`  envío de los lunes: ${semanalActivo && config.urlPublica ? `sí (preparación a las ${config.semanal.horaPreparar}:00, envío a las ${config.semanal.horaEnvio}:00, hora de Madrid)` : 'no'} · panel de gasto: ${config.admin ? `/admin (usuario ${config.admin.usuario})` : 'no (defina NUBERU_ADMIN_CONTRASENA)'}`);
});
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => { pararSemanal(); servidor.close(); await almacen.guardarYa(); process.exit(0); });
