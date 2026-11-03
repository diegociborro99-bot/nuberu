// Validación en el servidor de lo que llega de la interfaz (la interfaz valida lo mismo, pero no basta).
import { ESPECIALIDADES, TEMAS, MAX, solapa } from './datos.mjs';

export class ErrorHttp extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const mal = msg => { throw new ErrorHttp(400, msg); };

export function validarCorreo(email, dominios) {
  const e = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) || e.length > 200) mal('El formato del correo electrónico no es válido.');
  const dom = e.split('@')[1];
  if (!dominios.some(d => dom === d || dom.endsWith(`.${d}`))) mal(`Utilice su correo corporativo (…@${dominios[0]}).`);
  return e;
}

export function validarPerfil({ prof, especialidad, temas, nivel }) {
  if (!['med', 'enf', 'otr'].includes(prof)) mal('Profesión no válida.');
  if (ESPECIALIDADES.get(especialidad) !== prof) mal(ESPECIALIDADES.has(especialidad) ? 'Especialidad no válida para la profesión elegida.' : 'Especialidad no válida.');
  if (!Array.isArray(temas) || temas.some(t => typeof t !== 'string')) mal('Temas no válidos.');
  const desconocido = temas.find(t => !TEMAS.has(t));
  if (desconocido) mal(`Tema no válido: ${String(desconocido).slice(0, 60)}`);
  const unicos = [...new Set(temas)].filter(t => !solapa(especialidad, t)); // los que ya cubre la especialidad sobran
  if (unicos.length > MAX) mal(`Puede elegir hasta ${MAX} temas.`);
  if (![0, 1, 2].includes(nivel)) mal('Nivel de detalle no válido.');
  return { prof, especialidad, temas: unicos, nivel };
}

export function validarAlta(c, dominios) {
  const email = validarCorreo(c.email, dominios);
  if (c.consentimiento !== true) mal('Debe aceptar el consentimiento para recibir el boletín.');
  return { email, ...validarPerfil(c) };
}

/** Cambios de preferencias sobre la suscripción actual (solo los campos que llegan). */
export function validarCambios(c, actual) {
  const nuevo = { prof: actual.prof, especialidad: actual.especialidad, temas: actual.temas, nivel: actual.nivel };
  for (const k of Object.keys(nuevo)) if (c[k] !== undefined) nuevo[k] = c[k];
  return validarPerfil(nuevo);
}
