#!/usr/bin/env node
// Servidor de desarrollo: construye la interfaz y la sirve en http://localhost:5173 (la demo de la ponencia; la web de alta, en /alta)
// y la reconstruye al guardar cualquier archivo de src/ o la configuración.
// Para abrirla desde el móvil en la misma red: HOST=0.0.0.0 npm run dev
import http from 'node:http';
import { watch } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { construir } from './build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 5173;
const HOST = process.env.HOST || 'localhost';

let paginas = await construir();
let espera;
const reconstruir = () => {
  clearTimeout(espera);
  espera = setTimeout(async () => {
    try { paginas = await construir({ silencioso: true }); console.log(`↻ reconstruido a las ${new Date().toLocaleTimeString('es-ES')}`); }
    catch (e) { console.error(`✗ ${e.message}`); }
  }, 120);
};
watch(path.join(ROOT, 'src'), { recursive: true }, reconstruir);
watch(path.join(ROOT, 'nuberu.config.json'), reconstruir);

http.createServer((req, res) => {
  // como el servidor: con la demo de la ponencia, la portada es la demo y la web de alta está en /alta (los ?t= y ?ensayo, al alta)
  const { pathname, search, searchParams } = new URL(req.url, 'http://localhost');
  const portada = pathname === '/' || pathname === '/index.html';
  if (portada && paginas.ponencia && ['t', 'accion', 'ensayo'].some(k => searchParams.has(k))) { res.writeHead(302, { location: `/alta${search}` }); return res.end(); }
  const html = portada ? paginas.ponencia || paginas.index : ['/alta', '/alta/', '/alta.html'].includes(pathname) ? paginas.index : ['/ponencia', '/ponencia/', '/ponencia.html'].includes(pathname) ? paginas.ponencia : null;
  if (html) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(html);
  } else {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('No encontrado');
  }
}).listen(PORT, HOST, () => console.log(`Nuberu en http://${HOST}:${PORT} (la demo de la ponencia; el alta, en /alta) · Ctrl+C para salir`));
