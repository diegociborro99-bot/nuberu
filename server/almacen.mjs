// Almacén de la demo: un fichero JSON (suscripciones, boletines, resúmenes y contadores) que se escribe
// de forma atómica (fichero temporal + rename). En Railway, DATA_DIR debe apuntar a un volumen.
import { readFileSync, renameSync, existsSync } from 'node:fs';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';

const MAX_BOLETINES = 1000, MAX_RESUMENES = 5000;
const vacio = () => ({ version: 1, suscripciones: {}, boletines: {}, resumenes: {}, contadores: { dia: '', boletines: 0 } });

function cargar(ruta) {
  if (!existsSync(ruta)) return vacio();
  try { return { ...vacio(), ...JSON.parse(readFileSync(ruta, 'utf8')) }; }
  catch (e) {
    const copia = `${ruta}.corrupto-${Date.now()}`;
    renameSync(ruta, copia);
    console.error(`Almacén ilegible (${e.message}); se aparta en ${copia} y se empieza de cero.`);
    return vacio();
  }
}
const recortar = (obj, max) => { const k = Object.keys(obj); for (const x of k.slice(0, Math.max(0, k.length - max))) delete obj[x]; };

export function crearAlmacen(ruta) {
  const datos = cargar(ruta);
  const porToken = new Map(), porEmail = new Map();
  const indexar = s => { porToken.set(s.token, s); porEmail.set(s.email, s); };
  Object.values(datos.suscripciones).forEach(indexar);

  let temporizador = null, cola = Promise.resolve();
  const guardarYa = () => {
    clearTimeout(temporizador); temporizador = null;
    const json = JSON.stringify(datos), tmp = `${ruta}.tmp`;
    cola = cola.then(async () => { await mkdir(path.dirname(ruta), { recursive: true }); await writeFile(tmp, json); await rename(tmp, ruta); })
      .catch(e => console.error(`No se ha podido guardar el almacén: ${e.message}`));
    return cola;
  };
  // como mucho una escritura cada 200 ms, y siempre en los 200 ms siguientes a un cambio (aunque no paren de llegar)
  const guardar = () => { temporizador ||= setTimeout(() => { temporizador = null; guardarYa(); }, 200); };

  return {
    porToken: t => porToken.get(t) || null,
    porEmail: e => porEmail.get(e) || null,
    crearSuscripcion(s) { datos.suscripciones[s.id] = s; indexar(s); guardar(); return s; },
    actualizar(s, cambios) { Object.assign(s, cambios, { actualizada: new Date().toISOString() }); guardar(); return s; },
    guardarBoletin(b, suscripcionId) {
      datos.boletines[b.id] = { ...b, suscripcionId }; recortar(datos.boletines, MAX_BOLETINES);
      const s = Object.values(datos.suscripciones).find(x => x.id === suscripcionId);
      if (s) s.ultimoBoletin = b.id;
      guardar();
    },
    boletin: id => datos.boletines[id] || null,
    /** Anota que se abrió el boletín esa semana (la estrella). Devuelve las estrellas: semanas distintas con apertura. */
    registrarApertura(s, semana) { s.semanas ||= []; if (!s.semanas.includes(semana)) { s.semanas.push(semana); guardar(); } return s.semanas.length; },
    marcarEnviado(id) { if (datos.boletines[id]) { datos.boletines[id].enviado = true; guardar(); } },
    resumenes: {
      get: k => datos.resumenes[k] || null,
      set: (k, v) => { datos.resumenes[k] = v; recortar(datos.resumenes, MAX_RESUMENES); guardar(); },
    },
    /** Suma un boletín al contador del día y devuelve el total de hoy. */
    contarBoletinHoy() {
      const hoy = new Date().toISOString().slice(0, 10);
      if (datos.contadores.dia !== hoy) datos.contadores = { dia: hoy, boletines: 0 };
      datos.contadores.boletines++; guardar();
      return datos.contadores.boletines;
    },
    guardarYa,
  };
}
