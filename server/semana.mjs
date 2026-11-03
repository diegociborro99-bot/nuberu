// Semana ISO (AAAA-Www) en hora de Madrid: la unidad de la estrella de Nuberu.
export function semanaISO(fecha = new Date(), zona = 'Europe/Madrid') {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(fecha).split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));   // el jueves de esa semana decide el año
  const semana = Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(semana).padStart(2, '0')}`;
}

/** Fecha AAAA-MM-DD en hora de Madrid: el día del contador de gasto. */
export const diaLocal = (fecha = new Date(), zona = 'Europe/Madrid') => new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(fecha);
