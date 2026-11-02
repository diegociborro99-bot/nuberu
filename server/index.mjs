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

const config = leerConfig();
const pruebas = process.env.NUBERU_PRUEBAS === '1' || process.argv.includes('--pruebas');
let ia, fuentes;
if (pruebas) ({ ia, fuentes } = (await import('./pruebas.mjs')).modoPruebas());
else {
  const [catalogo, { buscarPubmed }, { leerFeed }] = await Promise.all([import('./boletin/catalogo.mjs'), import('./boletin/pubmed.mjs'), import('./boletin/rss.mjs')]);
  ia = crearIA(); fuentes = { catalogo, buscarPubmed, leerFeed };
}

const html = await build({ silencioso: true });
const almacen = crearAlmacen(path.join(config.dataDir, 'nuberu.json'));
const enviarBoletin = crearEnvio({ resendKey: pruebas ? null : config.resendKey, remitente: config.remitente, buzon: path.join(config.dataDir, 'correos'), hospital: config.hospital });
if (!config.urlPublica && !pruebas) console.warn('Aviso: sin NUBERU_URL, los correos solo se envían si la página se abre desde localhost o la red local.');
const app = crearApp({
  config, almacen, ia,
  crearBoletin: (sus, { progreso }) => generarBoletin(sus, { ia, fuentes, cache: almacen.resumenes, progreso }),
  enviarBoletin, enviarAcceso: enviarBoletin.acceso, enviarConfirmacion: enviarBoletin.confirmacion,
  pagina: () => html,
  png: readFileSync(path.join(RAIZ, 'src', 'assets', 'nuberu-correo.png')),
});

const servidor = http.createServer(app).listen(config.puerto, config.host, () => {
  console.log(`Nuberu en http://${config.host}:${config.puerto}${pruebas ? ' · MODO PRUEBAS' : ''}`);
  console.log(`  IA: ${ia ? `sí (${ia.modelo})` : 'no (plan B: textos de las fuentes sin resumir)'} · correo: ${config.resendKey && !pruebas ? `Resend (${config.remitente})` : `buzón local en ${path.join(config.dataDir, 'correos')}`}`);
  console.log(`  enlaces: ${config.urlPublica || 'según la dirección de cada petición (defina NUBERU_URL en producción)'} · datos: ${config.dataDir}`);
});
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, async () => { servidor.close(); await almacen.guardarYa(); process.exit(0); });
