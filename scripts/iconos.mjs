#!/usr/bin/env node
// Genera los PNG de los iconos del correo (los gestores de correo no muestran SVG) a partir de las formas de
// server/iconos.mjs, al doble de tamaño, en src/assets/iconos/. Para regenerarlos: node scripts/iconos.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ICONOS_CORREO, svgIcono } from '../server/iconos.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const DIR_ICONOS = path.join(AQUI, '..', 'src', 'assets', 'iconos');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { chromium } = await import('playwright');
  const salida = process.argv[2] || DIR_ICONOS;
  await mkdir(salida, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ deviceScaleFactor: 1 });
  for (const [nombre, [forma, color]] of Object.entries(ICONOS_CORREO)) {
    await p.setContent(`<html><body style="margin:0;background:transparent">${svgIcono(forma, color, 40)}</body></html>`);
    await writeFile(path.join(salida, `${nombre}.png`), await p.locator('svg').screenshot({ omitBackground: true }));
  }
  await b.close();
  console.log(`${Object.keys(ICONOS_CORREO).length} iconos en ${path.relative(process.cwd(), salida) || salida}`);
}
