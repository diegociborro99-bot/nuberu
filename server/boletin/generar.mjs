// Genera un boletín por pasos: busca candidatos, la IA hace una lista corta de cada grupo, elige las noticias y las
// resume, y si la IA no está o falla, sale igual con los textos reales de las fuentes (plan B).
// Lo caro se hace una vez y se comparte: la lista corta, una vez por grupo (especialidad o tema) y semana; la elección,
// una vez por perfil y semana (vale para los tres niveles); cada resumen, una vez por artículo y nivel. Lo que se
// está pidiendo ya para otro boletín se espera en vez de pedirlo dos veces. Cada boletín anota lo que ha costado.
import { randomUUID } from 'node:crypto';
import { reunirCandidatos } from './candidatos.mjs';
import { calcularCupos, ajustarCupos } from './reparto.mjs';
import { esClinica } from './modelos.mjs';
import { semanaISO } from '../semana.mjs';

const CONCURRENCIA = 4;
/** Caracteres de fuente para que una noticia clínica dé para Tormenta; con menos, se resume en Chaparrón. */
export const MIN_TORMENTA = 800;
/** Tamaño de la lista corta por grupo: los grupos con más candidatos pasan antes por el filtrado (gama ligera). */
export const LISTA_CORTA = { especialidad: 15, tema: 7 };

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

// una sola vez por clave: de la caché si ya está, esperando si otro boletín la está pidiendo; los fallos no se guardan
const enCurso = new WeakMap();
async function unaVez(cache, clave, fn, cuenta) {
  const hecho = cache.get(clave);
  if (hecho) { cuenta.reutilizados++; return hecho; }
  if (!enCurso.has(cache)) enCurso.set(cache, new Map());
  const pendientes = enCurso.get(cache);
  if (pendientes.has(clave)) { cuenta.reutilizados++; return pendientes.get(clave); }
  const p = fn().then(v => { cache.set(clave, v); return v; }).finally(() => pendientes.delete(clave));
  pendientes.set(clave, p);
  return p;
}

// lista corta de cada grupo con muchos candidatos (orden de la IA; si falla, la lista tal cual)
async function listasCortas(candidatos, { especialidad, temas }, { ia, cache, semana, listaCorta, cuenta, registro }) {
  const corta = async (lista, nombre, max) => {
    if (!ia.filtrar || lista.length <= max) return lista;
    try {
      const ids = await unaVez(cache, `fil:${semana}:${nombre}`, () => ia.filtrar({ grupo: nombre, candidatos: lista, max }, { cuenta }), cuenta);
      const porId = new Map(lista.map(a => [a.id, a])), elegidos = ids.map(id => porId.get(id)).filter(Boolean);
      // si la lista corta se hizo con otros candidatos (otro día de la semana), se completa con los de hoy
      return [...elegidos, ...lista.filter(a => !ids.includes(a.id))].slice(0, max);
    } catch (e) { registro.warn(`IA (lista corta de ${nombre}) no disponible; se elige entre todos: ${e.message}`); return lista; }
  };
  const [esp, ...porTema] = await Promise.all([corta(candidatos.especialidad, especialidad, listaCorta.especialidad),
    ...temas.map(t => corta(candidatos.temas[t] || [], t, listaCorta.tema))]);
  return { especialidad: esp, temas: Object.fromEntries(temas.map((t, i) => [t, porTema[i]])) };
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
 * @param deps { ia (o null), fuentes: { catalogo, buscarPubmed, leerFeed, hoy? }, cache: { get, set }, progreso(fase, detalle), listaCorta?,
 *               textoCompleto? (art → { texto, licencia, pmcid } o null: texto completo en abierto para Tormenta) }
 */
export async function generarBoletin(sus, { ia, fuentes, cache, progreso = () => {}, registro = console, listaCorta = LISTA_CORTA, textoCompleto = null }) {
  const { especialidad, prof, temas, nivel } = sus;
  const semana = semanaISO(fuentes.hoy || new Date()), cuenta = { usd: 0, llamadas: 0, reutilizados: 0 };
  progreso('buscando');
  const todos = await reunirCandidatos({ especialidad, temas }, fuentes);
  progreso('eligiendo');
  const candidatos = ia ? await listasCortas(todos, sus, { ia, cache, semana, listaCorta, cuenta, registro }) : todos;
  const cupos = ajustarCupos(calcularCupos(temas), candidatos);
  const modo = ia ? 'ia' : 'basico';
  let propuesta = null;
  if (ia) {
    try { propuesta = await unaVez(cache, `sel:${semana}:${prof}|${especialidad}|${temas.join('|')}`, () => ia.seleccionar({ especialidad, prof, temas, cupos, candidatos }, { cuenta }), cuenta); }
    catch (e) { registro.warn(`IA (selección) no disponible; elige el código y la IA sigue resumiendo: ${e.message}`); }
  }
  const { seleccion, pregunta } = validarSeleccion(propuesta, candidatos, cupos);
  let hechos = 0;
  progreso('resumiendo', { hechos, total: seleccion.length });
  const items = await enParalelo(intercalar(seleccion), CONCURRENCIA, async ({ art, grupo }) => {
    let r = null, nivelItem = nivel, completo = false;
    const clinica = esClinica(art, grupo);
    // el resumen hecho con el texto completo se guarda aparte (…:2:tc) del hecho con el abstract: así la marca
    // «artículo completo» dice siempre de dónde salió
    const resumir = (a, n, sufijo = '') => unaVez(cache, `${art.id}:${n}${sufijo}`, () => ia.resumir(a, n, { clinica, cuenta }), cuenta);
    if (modo === 'ia') {
      try {
        // Tormenta en lo clínico: con el texto completo en abierto si lo hay; si la fuente no da para tanto, Chaparrón
        // (sin gastar la gama potente en una nota de tres líneas), y la noticia lo dice
        if (nivel === 2 && clinica) {
          const hecho = cache.get(`${art.id}:2:tc`);   // ya resumido con el texto completo: no hace falta pedirlo otra vez
          if (hecho) { r = hecho; completo = true; cuenta.reutilizados++; }
          else {
            const tc = textoCompleto ? await textoCompleto(art).catch(() => null) : null;
            if (tc?.texto) { completo = true; r = await resumir({ ...art, resumen: tc.texto, textoCompleto: { licencia: tc.licencia, pmcid: tc.pmcid } }, 2, ':tc'); }
            else if ((art.resumen || '').length < MIN_TORMENTA) nivelItem = 1;
          }
        }
        r ||= await resumir(art, nivelItem);
        if (nivelItem === 2 && clinica && r?.suficiente === false) { nivelItem = 1; completo = false; r = await resumir(art, 1); }
      } catch (e) { registro.warn(`IA (resumen ${art.id}) no disponible, texto de la fuente: ${e.message}`); r = null; completo = false; }
    }
    r ||= resumenBasico(art, nivelItem);
    progreso('resumiendo', { hechos: ++hechos, total: seleccion.length });
    return {
      id: art.id, grupo, etiqueta: grupo === 'especialidad' ? corto(especialidad) : grupo, tipo: art.tipo, fuente: art.fuente, clase: art.clase,
      url: art.url, fecha: art.fecha, idioma: art.idioma, titular: r.titular, resumen: r.resumen, minutos: r.minutos, sinIA: !!r.basico,
      nivel: nivelItem, bajado: nivelItem < nivel, textoCompleto: completo && nivelItem === 2 && !r.basico,
    };
  });
  progreso('listo');
  return {
    id: randomUUID(), creado: new Date().toISOString(), especialidad, prof, temas: [...temas], nivel,
    items, pregunta: propuesta ? pregunta : null, modo,
    fuentes: [...new Set(items.map(i => i.fuente.replace(/^PubMed · .*/, 'PubMed')))],
    coste: { usd: Math.round(cuenta.usd * 1e6) / 1e6, llamadas: cuenta.llamadas, reutilizados: cuenta.reutilizados },
  };
}
