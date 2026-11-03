// Reparto de las tareas de IA entre tres gamas de modelos, para pagar solo lo que cada tarea necesita:
//   ligero      → filtrar candidatos y resumir lo sencillo (Orbayu y noticias no clínicas)
//   intermedio  → elegir las 10 noticias y la pregunta (una vez por perfil y semana) y resumir lo clínico en Chaparrón
//   potente     → resumir lo clínico en Tormenta, donde un error en una cifra cuesta más
// Si una gama falla o rechaza la petición, la tarea pasa a la siguiente (ia.mjs).
import { TEMAS } from '../datos.mjs';

export const GAMAS = ['ligero', 'intermedio', 'potente'];

export function modelosDe(env = process.env) {
  return {
    ligero: env.NUBERU_MODELO_LIGERO || 'claude-haiku-5-5',
    intermedio: env.NUBERU_MODELO_INTERMEDIO || 'claude-sonnet-5-5',
    potente: env.NUBERU_MODELO_POTENTE || 'claude-opus-5-5',
  };
}

/** Dólares por millón de tokens (tarifa estándar de la API; con prompts de hasta 100 000 tokens en el ligero). */
export const PRECIOS = {
  'claude-haiku-5-5': { entrada: 0.10, salida: 0.50 },
  'claude-sonnet-5-5': { entrada: 2, salida: 10 },
  'claude-opus-5-5': { entrada: 4, salida: 20 },
};
const MAS_CARO = Object.values(PRECIOS).reduce((a, b) => (b.salida > a.salida ? b : a));

/** El respaldo automático del servidor (fallbacks) no existe para los modelos ligeros. */
export const admiteRespaldo = modelo => !/haiku/.test(modelo);

const CLINICOS = new Set(['clinica', 'evidencia']);
/** Noticia clínica: de la especialidad, de un tema clínico o de evidencia, o de una revista u organismo oficial (con cifras que importan). */
export const esClinica = (art, grupo) => grupo === 'especialidad' || CLINICOS.has(TEMAS.get(grupo)) || ['revista', 'oficial'].includes(art.clase);

export function gamaPara(tarea, { nivel = 0, clinica = false } = {}) {
  if (tarea === 'filtrar') return 'ligero';
  if (tarea === 'seleccionar' || tarea === 'fechas') return 'intermedio';
  if (tarea === 'resumir') return nivel === 0 || !clinica ? 'ligero' : nivel === 1 ? 'intermedio' : 'potente';
  throw new Error(`Tarea de IA desconocida: ${tarea}`);
}

/** Búsqueda web de la IA: 10 $ por cada 1000 búsquedas (aparte de los tokens). */
export const PRECIO_BUSQUEDA = 0.01;

/** Coste en dólares de una llamada a partir de su `usage`: caché escrita 1,25×, leída 0,1×; en lote, la mitad; más las búsquedas web. */
export function costeUso(modelo, uso, { lote = false } = {}) {
  if (!uso) return 0;
  const p = PRECIOS[modelo] || MAS_CARO;
  const entrada = (uso.input_tokens || 0) + 1.25 * (uso.cache_creation_input_tokens || 0) + 0.1 * (uso.cache_read_input_tokens || 0);
  return ((entrada * p.entrada + (uso.output_tokens || 0) * p.salida) / 1e6) * (lote ? 0.5 : 1) + (uso.server_tool_use?.web_search_requests || 0) * PRECIO_BUSQUEDA;
}
