#!/usr/bin/env node
// Genera dist/index.html: un único archivo autocontenido, con las fuentes, los estilos,
// la mascota, la librería del QR y el código en línea. Funciona sin conexión.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { minify } from 'terser';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NM = path.join(ROOT, 'node_modules');
const leer = (...p) => readFile(path.join(ROOT, ...p), 'utf8');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const FUENTES = [['Poppins', 500], ['Poppins', 600], ['Poppins', 700], ['Inter', 400], ['Inter', 500], ['Inter', 600], ['Inter', 700]];

async function leerConfig() {
  const config = JSON.parse(await leer('nuberu.config.json'));
  for (const k of ['hospital', 'dpd']) if (typeof config[k] !== 'string' || !config[k].trim()) throw new Error(`nuberu.config.json: falta «${k}»`);
  if (!Array.isArray(config.dominios) || !config.dominios.length) throw new Error('nuberu.config.json: «dominios» debe ser una lista con al menos un dominio');
  return config;
}

export async function build({ silencioso = false } = {}) {
  const config = await leerConfig();

  // 1 · plantilla: marcadores {{...}} (antes de insertar CSS y JS, para no tocar su contenido)
  const svg = await leer('src', 'assets', 'nuberu.svg');
  const nube = svg.match(/id="body"[^>]*\sd="([^"]+)"/)?.[1];
  if (!nube) throw new Error('src/assets/nuberu.svg: no se encuentra el trazado con id="body"');
  const vars = { nube, dominio: config.dominios[0], dpd: config.dpd, hospital: config.hospital };
  let html = (await leer('src', 'index.html')).replace(/\{\{(\w+)\}\}/g, (m, k) => {
    if (!(k in vars)) throw new Error(`src/index.html: marcador desconocido ${m}`);
    return esc(vars[k]);
  });

  // 2 · fuentes (SIL OFL 1.1) desde @fontsource, en base64
  const fuentes = (await Promise.all(FUENTES.map(async ([familia, peso]) => {
    const pkg = familia.toLowerCase();
    const woff2 = await readFile(path.join(NM, '@fontsource', pkg, 'files', `${pkg}-latin-${peso}-normal.woff2`));
    return `@font-face{font-family:'${familia}';font-weight:${peso};font-style:normal;font-display:swap;src:url(data:font/woff2;base64,${woff2.toString('base64')}) format('woff2')}`;
  }))).join('\n');

  // 3 · librería del QR (MIT), minificada
  const qrPkg = JSON.parse(await readFile(path.join(NM, 'qrcode-generator', 'package.json'), 'utf8'));
  const qr = (await minify(await readFile(path.join(NM, 'qrcode-generator', 'qrcode.js'), 'utf8'))).code;

  // 4 · código de la app: datos.js + app.js + servidor.js en un mismo ámbito, con CONFIG
  const js = `(() => {\n'use strict';\nconst CONFIG = ${JSON.stringify(config)};\n${await leer('src', 'js', 'datos.js')}\n${await leer('src', 'js', 'app.js')}\n${await leer('src', 'js', 'servidor.js')}\n})();`;

  const sustituir = (buscado, nuevo) => {
    if (!html.includes(buscado)) throw new Error(`src/index.html: falta «${buscado}»`);
    html = html.replace(buscado, () => nuevo); // con función, los «$» del código no se interpretan
  };
  sustituir('<link rel="stylesheet" href="styles.css">', `<style>\n${fuentes}\n${await leer('src', 'styles.css')}</style>`);
  sustituir('<script src="js/datos.js"></script>\n<script src="js/app.js"></script>\n<script src="js/servidor.js"></script>',
    `<script>\n/* qrcode-generator ${qrPkg.version} · (c) 2009 Kazuhiko Arase · licencia MIT · https://github.com/kazuhikoarase/qrcode-generator */\n${qr}\n</script>\n<script>\n${js}\n</script>`);

  html = html.replace(/<!-- El build sustituye[^>]*-->\n/g, ''); // notas solo útiles en el código fuente

  await mkdir(path.join(ROOT, 'dist'), { recursive: true });
  await writeFile(path.join(ROOT, 'dist', 'index.html'), html);
  if (!silencioso) console.log(`dist/index.html · ${Math.round(Buffer.byteLength(html) / 1024)} KB`);
  return html;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  build().catch(e => { console.error(`✗ ${e.message}`); process.exit(1); });
}
