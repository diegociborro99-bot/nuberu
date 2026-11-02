// La regla del 50 % (p. 6 del proyecto): la especialidad nunca baja de la mitad del boletín.
// Sin temas extra, las 10 noticias son de la especialidad; con temas, 5 y 5 repartidas a partes iguales.
export const TOTAL = 10;

export function calcularCupos(temas) {
  if (!temas.length) return { especialidad: TOTAL, temas: {} };
  const libres = TOTAL / 2, base = Math.floor(libres / temas.length), resto = libres % temas.length;
  return { especialidad: TOTAL / 2, temas: Object.fromEntries(temas.map((t, i) => [t, base + (i < resto ? 1 : 0)])) };
}

/**
 * Ajusta los cupos a los candidatos disponibles: si un tema no tiene bastantes, sus plazas pasan
 * a los otros temas que tengan de sobra y, si aún sobran, a la especialidad (que así nunca baja del 50 %).
 */
export function ajustarCupos(cupos, candidatos) {
  const disp = t => (candidatos.temas[t] || []).length;
  const temas = Object.fromEntries(Object.entries(cupos.temas).map(([t, n]) => [t, Math.min(n, disp(t))]));
  let sobra = Object.entries(cupos.temas).reduce((s, [t, n]) => s + n - temas[t], 0);
  for (let movido = true; sobra > 0 && movido;) {
    movido = false;
    for (const t of Object.keys(temas)) if (sobra > 0 && temas[t] < disp(t)) { temas[t]++; sobra--; movido = true; }
  }
  const especialidad = Math.min(cupos.especialidad + sobra, candidatos.especialidad.length);
  return { especialidad, temas };
}
