#!/usr/bin/env node
// Iconos propios de Nuberu para el correo (los gestores de correo no muestran SVG): se dibujan aquí en SVG, con el
// mismo trazo redondeado que los de la web, y se guardan en PNG al doble de tamaño en src/assets/iconos/.
// El servidor los sirve en /correo/iconos/<nombre>.png. Para regenerarlos: node scripts/iconos.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const DIR_ICONOS = path.join(AQUI, '..', 'src', 'assets', 'iconos');

const AZUL = '#0B63C9', MARINO = '#0A2A5E', NARANJA = '#A85000', BLANCO = '#FFFFFF';
const trazo = (color, ancho = 2.4) => `fill="none" stroke="${color}" stroke-width="${ancho}" stroke-linecap="round" stroke-linejoin="round"`;
const FORMAS = {
  estrella: c => `<path d="M12 3.2l2.6 5.3 5.8.85-4.2 4.1 1 5.8L12 16.5l-5.2 2.75 1-5.8-4.2-4.1 5.8-.85z" fill="${c}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round"/>`,
  rayo: c => `<path d="M13.5 2.5L5.5 13.5h5.6l-1.1 8 8.5-11.6h-5.8z" fill="${c}" stroke="${c}" stroke-width="1.2" stroke-linejoin="round"/>`,
  calendario: c => `<g ${trazo(c)}><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></g><circle cx="8.5" cy="14.5" r="1.3" fill="${c}"/><circle cx="12" cy="14.5" r="1.3" fill="${c}"/>`,
  'pulgar-arriba': c => `<g ${trazo(c, 2.2)}><rect x="3" y="10.5" width="4" height="9.5" rx="1.2"/><path d="M7 11.5l3.6-6.9c.55-1.05 2-1.25 2.75-.35.4.5.55 1.15.4 1.8L13 9.5h5.3c1.35 0 2.35 1.25 2.05 2.55l-1.3 6.15c-.2 1.05-1.1 1.8-2.15 1.8H7"/></g>`,
  'pulgar-abajo': c => `<g transform="rotate(180 12 12)" ${trazo(c, 2.2)}><rect x="3" y="10.5" width="4" height="9.5" rx="1.2"/><path d="M7 11.5l3.6-6.9c.55-1.05 2-1.25 2.75-.35.4.5.55 1.15.4 1.8L13 9.5h5.3c1.35 0 2.35 1.25 2.05 2.55l-1.3 6.15c-.2 1.05-1.1 1.8-2.15 1.8H7"/></g>`,
  'flecha-arriba': c => `<path d="M12 19V5M6 11l6-6 6 6" ${trazo(c, 2.8)}/>`,
  'flecha-abajo': c => `<path d="M12 5v14M6 13l6 6 6-6" ${trazo(c, 2.8)}/>`,
  'flecha-derecha': c => `<path d="M5 12h14M13 6l6 6-6 6" ${trazo(c, 2.6)}/>`,
  mas: c => `<path d="M12 5v14M5 12h14" ${trazo(c, 2.8)}/>`,
};
/** Nombre del PNG → [forma, color]. */
export const ICONOS = {
  'estrella-blanca': ['estrella', BLANCO], 'rayo-naranja': ['rayo', NARANJA], 'calendario-marino': ['calendario', MARINO],
  'pulgar-arriba': ['pulgar-arriba', AZUL], 'pulgar-abajo': ['pulgar-abajo', AZUL],
  'flecha-arriba-blanca': ['flecha-arriba', BLANCO], 'flecha-abajo-blanca': ['flecha-abajo', BLANCO], 'mas-blanco': ['mas', BLANCO],
  'flecha-derecha-azul': ['flecha-derecha', AZUL],
};
export const svgIcono = (forma, color, tam = 24) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${tam}" height="${tam}">${FORMAS[forma](color)}</svg>`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { chromium } = await import('playwright');
  const salida = process.argv[2] || DIR_ICONOS;
  await mkdir(salida, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ deviceScaleFactor: 1 });
  for (const [nombre, [forma, color]] of Object.entries(ICONOS)) {
    await p.setContent(`<html><body style="margin:0;background:transparent">${svgIcono(forma, color, 40)}</body></html>`);
    await writeFile(path.join(salida, `${nombre}.png`), await p.locator('svg').screenshot({ omitBackground: true }));
  }
  await b.close();
  console.log(`${Object.keys(ICONOS).length} iconos en ${path.relative(process.cwd(), salida) || salida}`);
}
