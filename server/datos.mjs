// Catálogos de la interfaz (src/js/datos.js) disponibles también en el servidor.
// datos.js es un script de navegador sin exportaciones; aquí se evalúa en un ámbito propio
// para no duplicar las listas de especialidades, temas y niveles.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RUTA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'js', 'datos.js');
const fuente = readFileSync(RUTA, 'utf8');
const datos = new Function(`${fuente}\nreturn { MED, ENF, OTR, LISTS, CATS, OVERLAP, LEVELS, MAX };`)();

export const { MED, ENF, OTR, LISTS, CATS, OVERLAP, LEVELS, MAX } = datos;
/** Todas las especialidades, profesiones y unidades: nombre → profesión ('med' | 'enf' | 'otr'). */
export const ESPECIALIDADES = new Map(Object.entries(LISTS).flatMap(([prof, l]) => l.map(s => [s.n, prof])));
/** Todos los temas: nombre → id de categoría. */
export const TEMAS = new Map(CATS.flatMap(c => c.t.map(t => [t, c.id])));
export const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** ¿El tema ya lo cubre la especialidad? (misma regla que la interfaz) */
export const solapa = (especialidad, tema) => OVERLAP.some(([re, t]) => t === tema && re.test(norm(especialidad)));
