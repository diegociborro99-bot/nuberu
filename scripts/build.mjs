#!/usr/bin/env node
// Genera dos páginas autocontenidas, con las fuentes, los estilos, la mascota, la librería del QR y el código en línea.
// Las dos funcionan sin conexión:
//   dist/index.html     la web de alta (la que sirve el servidor en /alta)
//   dist/ponencia.html  la demo interactiva para la ponencia (la portada del servidor, y también /ponencia)
// Con --pages (lo que se publica en GitHub Pages, sin servidor), la portada es la demo:
//   dist/index.html y dist/ponencia.html  la demo de la ponencia
//   dist/alta.html                        la web de alta
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { minify } from 'terser';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NM = path.join(ROOT, 'node_modules');
const leer = (...p) => readFile(path.join(ROOT, ...p), 'utf8');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const FUENTES = [['Poppins', 500], ['Poppins', 600], ['Poppins', 700], ['Inter', 400], ['Inter', 500], ['Inter', 600], ['Inter', 700]];

/** Comprueba la configuración del centro. El bloque «ponencia» es opcional: sin él no se genera la demo de la ponencia. */
function validarConfig(config) {
  for (const k of ['hospital', 'dpd']) if (typeof config[k] !== 'string' || !config[k].trim()) throw new Error(`nuberu.config.json: falta «${k}»`);
  if (!Array.isArray(config.dominios) || !config.dominios.length) throw new Error('nuberu.config.json: «dominios» debe ser una lista con al menos un dominio');
  const p = config.ponencia;
  if (p == null) return config;
  if (typeof p.evento !== 'string' || !p.evento.trim()) throw new Error('nuberu.config.json: falta «ponencia.evento» (nombre de la jornada de la demo de la ponencia)');
  for (const k of ['ponente', 'cargo']) if (p[k] != null && typeof p[k] !== 'string') throw new Error(`nuberu.config.json: «ponencia.${k}» debe ser un texto`);
  return config;
}

/** Sustituye los marcadores {{...}} de una plantilla (antes de insertar CSS y JS, para no tocar su contenido). */
function rellenar(html, vars, archivo) {
  return html.replace(/\{\{(\w+)\}\}/g, (m, k) => {
    if (!(k in vars)) throw new Error(`${archivo}: marcador desconocido ${m}`);
    return esc(vars[k]);
  });
}

/** Inserta en la plantilla los estilos y los scripts en línea, en lugar de sus <link> y <script src>. */
function enLinea(html, archivo, cambios) {
  for (const [buscado, nuevo] of cambios) {
    if (!html.includes(buscado)) throw new Error(`${archivo}: falta «${buscado}»`);
    html = html.replace(buscado, () => nuevo); // con función, los «$» del código no se interpretan
  }
  return html.replace(/<!-- El build sustituye[^>]*-->\n/g, ''); // notas solo útiles en el código fuente
}

/** Construye las dos páginas, las escribe en dist/ (o en «salida») y las devuelve: { index (la web de alta), ponencia }.
 *  Sin bloque «ponencia» en la configuración, ponencia es null (y se borra la de una configuración anterior).
 *  Con pages, la portada (index.html) es la demo de la ponencia y la web de alta va en alta.html. */
export async function construir({ silencioso = false, config: dada = null, salida = path.join(ROOT, 'dist'), pages = false } = {}) {
  const config = validarConfig(dada ?? JSON.parse(await leer('nuberu.config.json')));

  const svg = await leer('src', 'assets', 'nuberu.svg');
  const nube = svg.match(/id="body"[^>]*\sd="([^"]+)"/)?.[1];
  if (!nube) throw new Error('src/assets/nuberu.svg: no se encuentra el trazado con id="body"');

  // fuentes (SIL OFL 1.1) desde @fontsource, en base64
  const fuentes = (await Promise.all(FUENTES.map(async ([familia, peso]) => {
    const pkg = familia.toLowerCase();
    const woff2 = await readFile(path.join(NM, '@fontsource', pkg, 'files', `${pkg}-latin-${peso}-normal.woff2`));
    return `@font-face{font-family:'${familia}';font-weight:${peso};font-style:normal;font-display:swap;src:url(data:font/woff2;base64,${woff2.toString('base64')}) format('woff2')}`;
  }))).join('\n');

  // librería del QR (MIT), minificada
  const qrPkg = JSON.parse(await readFile(path.join(NM, 'qrcode-generator', 'package.json'), 'utf8'));
  const qr = `<script>\n/* qrcode-generator ${qrPkg.version} · (c) 2009 Kazuhiko Arase · licencia MIT · https://github.com/kazuhikoarase/qrcode-generator */\n${(await minify(await readFile(path.join(NM, 'qrcode-generator', 'qrcode.js'), 'utf8'))).code}\n</script>`;
  const datos = await leer('src', 'js', 'datos.js');

  // 1 · web de alta: datos.js + app.js + servidor.js en un mismo ámbito, con CONFIG
  const varsAlta = { nube, dominio: config.dominios[0], dpd: config.dpd, hospital: config.hospital };
  const jsAlta = `(() => {\n'use strict';\nconst CONFIG = ${JSON.stringify({ hospital: config.hospital, dominios: config.dominios })};\n${datos}\n${await leer('src', 'js', 'app.js')}\n${await leer('src', 'js', 'servidor.js')}\n})();`;
  const index = enLinea(rellenar(await leer('src', 'index.html'), varsAlta, 'src/index.html'), 'src/index.html', [
    ['<link rel="stylesheet" href="styles.css">', `<style>\n${fuentes}\n${await leer('src', 'styles.css')}</style>`],
    ['<script src="js/datos.js"></script>\n<script src="js/app.js"></script>\n<script src="js/servidor.js"></script>', `${qr}\n<script>\n${jsAlta}\n</script>`],
  ]);

  // 2 · demo de la ponencia: datos.js + ponencia.js, con CONFIG (sin datos del servidor: funciona igual con doble clic)
  const demoEnPortada = Boolean(pages && config.ponencia);
  const ponencia = config.ponencia ? await paginaPonencia(config, { nube, fuentes, qr, datos, alta: demoEnPortada ? 'alta.html' : null }) : null;

  // cada archivo con su página; los que no tocan en esta forma se borran (de una construcción anterior)
  const archivos = { 'index.html': demoEnPortada ? ponencia : index, 'ponencia.html': ponencia, 'alta.html': demoEnPortada ? index : null };
  await mkdir(salida, { recursive: true });
  await Promise.all(Object.entries(archivos).map(([f, h]) => h ? writeFile(path.join(salida, f), h) : rm(path.join(salida, f), { force: true })));
  if (!silencioso) {
    for (const [f, h] of Object.entries(archivos)) if (h) console.log(`${path.relative(ROOT, salida)}/${f} · ${Math.round(Buffer.byteLength(h) / 1024)} KB · ${h === index ? 'web de alta' : 'demo de la ponencia'}`);
    if (!ponencia) console.log('Sin bloque «ponencia» en nuberu.config.json: no se genera la demo de la ponencia');
  }
  return { index, ponencia };
}

/** La demo de la ponencia. «alta»: dónde está la web de alta, si no es la raíz del sitio (en GitHub Pages, alta.html). */
async function paginaPonencia(config, { nube, fuentes, qr, datos, alta }) {
  const { evento, ponente = '', cargo = '' } = config.ponencia;
  const varsPonencia = { nube, hospital: config.hospital, evento, ponente, cargo };
  const jsPonencia = `(() => {\n'use strict';\nconst CONFIG = ${JSON.stringify({ hospital: config.hospital, ponencia: config.ponencia, ...(alta && { alta }) })};\n${datos}\n${await leer('src', 'js', 'ponencia.js')}\n})();`;
  return enLinea(rellenar(await leer('src', 'ponencia.html'), varsPonencia, 'src/ponencia.html'), 'src/ponencia.html', [
    ['<link rel="stylesheet" href="ponencia.css">', `<style>\n${fuentes}\n${await leer('src', 'ponencia.css')}</style>`],
    ['<script src="js/datos.js"></script>\n<script src="js/ponencia.js"></script>', `${qr}\n<script>\n${jsPonencia}\n</script>`],
  ]);
}

/** Compatibilidad: construye las dos páginas y devuelve la de alta. */
export async function build(opciones) {
  return (await construir(opciones)).index;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  construir({ pages: process.argv.includes('--pages') }).catch(e => { console.error(`✗ ${e.message}`); process.exit(1); });
}
