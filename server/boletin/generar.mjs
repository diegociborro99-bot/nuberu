// Genera un boletín: busca candidatos, la IA elige y resume (con caché por artículo y nivel)
// y, si la IA no está o falla, sale igual con los textos reales de las fuentes (plan B).
import { randomUUID } from 'node:crypto';
import { reunirCandidatos } from './candidatos.mjs';
import { calcularCupos, ajustarCupos } from './reparto.mjs';

const CONCURRENCIA = 4;

// mismo nombre corto que la interfaz («Enf. Pediátrica», «Matrona»)
const corto = n => n.replace(/\s*\(.*\)$/, '').replace(/^Enfermería Obstétrico-Ginecológica$/, 'Matrona').replace(/^Enfermería (de |del )?/, 'Enf. $1');

/** Aplica los cupos a lo que proponga la IA: el código decide qué es válido y rellena los huecos. */
export function validarSeleccion(propuesta, candidatos, cuposIniciales) {
  const cupos = ajustarCupos(cuposIniciales, candidatos);
  const grupos = [['especialidad', candidatos.especialidad, cupos.especialidad], ...Object.entries(cupos.temas).map(([t, n]) => [t, candidatos.temas[t] || [], n])];
  const usados = new Set(), seleccion = [];
  for (const [grupo, lista, n] of grupos) {
    const porId = new Map(lista.map(a => [a.id, a]));
    const elegidos = (propuesta?.seleccion || []).filter(s => s.grupo === grupo && porId.has(s.id)).map(s => porId.get(s.id));
    for (const a of [...elegidos, ...lista]) {
      if (seleccion.filter(s => s.grupo === grupo).length >= n) break;
      if (!usados.has(a.id)) { usados.add(a.id); seleccion.push({ art: a, grupo }); }
    }
  }
  const p = propuesta?.pregunta;
  const pregunta = p && usados.has(p.id) && p.enunciado?.trim() && Array.isArray(p.opciones) && p.opciones.length === 3 && p.opciones.every(o => o?.trim())
    && Number.isInteger(p.correcta) && p.correcta >= 0 && p.correcta <= 2 ? { id: p.id, enunciado: p.enunciado.trim(), opciones: p.opciones.map(o => o.trim()), correcta: p.correcta, explicacion: (p.explicacion || '').trim() } : null;
  return { seleccion, pregunta, cupos };
}

// plan B: el texto real de la fuente, recortado por frases según el nivel
function resumenBasico(a, nivel) {
  const frases = a.resumen.match(/[^.!?]+[.!?]+(\s|$)/g) || [a.resumen];
  const max = [220, 420, 800][nivel];
  let r = '';
  for (const f of frases.slice(0, [1, 2, 4][nivel])) { if ((r + f).length > max && r) break; r += f; }
  r = r.trim() || a.resumen.slice(0, max);
  if (r.length > max) r = `${r.slice(0, max - 1).trimEnd()}…`;
  return { titular: a.titulo.length > 140 ? `${a.titulo.slice(0, 139)}…` : a.titulo, resumen: r, minutos: Math.min(5, Math.max(1, Math.round(r.split(/\s+/).length / 120) + 1)), basico: true };
}

async function enParalelo(lista, n, fn) {
  const out = new Array(lista.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => { while (i < lista.length) { const k = i++; out[k] = await fn(lista[k], k); } }));
  return out;
}

// especialidad, especialidad, tema, especialidad, tema…: variedad desde las primeras noticias
function intercalar(seleccion) {
  const esp = seleccion.filter(s => s.grupo === 'especialidad'), tem = seleccion.filter(s => s.grupo !== 'especialidad');
  const out = esp.splice(0, 2);
  while (esp.length || tem.length) { if (tem.length) out.push(tem.shift()); if (esp.length) out.push(esp.shift()); }
  return out;
}

/**
 * @param sus  { especialidad, prof, temas, nivel }
 * @param deps { ia (o null), fuentes: { catalogo, buscarPubmed, leerFeed, hoy? }, cache: { get, set }, progreso(fase, detalle) }
 */
export async function generarBoletin(sus, { ia, fuentes, cache, progreso = () => {}, registro = console }) {
  const { especialidad, prof, temas, nivel } = sus;
  progreso('buscando');
  const candidatos = await reunirCandidatos({ especialidad, temas }, fuentes);
  progreso('eligiendo');
  const cupos = ajustarCupos(calcularCupos(temas), candidatos);
  const modo = ia ? 'ia' : 'basico';
  let propuesta = null;
  if (ia) {
    try { propuesta = await ia.seleccionar({ especialidad, prof, temas, nivel, cupos, candidatos }); }
    catch (e) { registro.warn(`IA (selección) no disponible; elige el código y la IA sigue resumiendo: ${e.message}`); }
  }
  const { seleccion, pregunta } = validarSeleccion(propuesta, candidatos, cupos);
  let hechos = 0;
  progreso('resumiendo', { hechos, total: seleccion.length });
  const items = await enParalelo(intercalar(seleccion), CONCURRENCIA, async ({ art, grupo }) => {
    const clave = `${art.id}:${nivel}`;
    let r = cache.get(clave);
    if (!r && modo === 'ia') {
      try { r = await ia.resumir(art, nivel); cache.set(clave, r); }
      catch (e) { registro.warn(`IA (resumen ${art.id}) no disponible, texto de la fuente: ${e.message}`); }
    }
    r ||= resumenBasico(art, nivel);
    progreso('resumiendo', { hechos: ++hechos, total: seleccion.length });
    return {
      id: art.id, grupo, etiqueta: grupo === 'especialidad' ? corto(especialidad) : grupo, tipo: art.tipo, fuente: art.fuente, clase: art.clase,
      url: art.url, fecha: art.fecha, idioma: art.idioma, titular: r.titular, resumen: r.resumen, minutos: r.minutos, sinIA: !!r.basico,
    };
  });
  progreso('listo');
  return {
    id: randomUUID(), creado: new Date().toISOString(), especialidad, prof, temas: [...temas], nivel,
    items, pregunta: propuesta ? pregunta : null, modo, modelo: ia ? ia.modelo : null,
    fuentes: [...new Set(items.map(i => i.fuente.replace(/^PubMed · .*/, 'PubMed')))],
  };
}
