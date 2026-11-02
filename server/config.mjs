// Configuración del servidor: datos del centro (nuberu.config.json) y variables de entorno.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function leerConfig(env = process.env) {
  const centro = JSON.parse(readFileSync(path.join(RAIZ, 'nuberu.config.json'), 'utf8'));
  const extra = (env.DOMINIOS_EXTRA || '').split(',').map(d => d.trim().toLowerCase()).filter(Boolean);
  const url = env.NUBERU_URL || (env.RAILWAY_PUBLIC_DOMAIN ? `https://${env.RAILWAY_PUBLIC_DOMAIN}` : '');
  const entero = (v, def) => (Number.isInteger(+v) && +v > 0 ? +v : def);
  return {
    puerto: entero(env.PORT, 3000), host: env.HOST || '0.0.0.0',
    dataDir: env.DATA_DIR || path.join(RAIZ, 'datos'),
    hospital: centro.hospital, dpd: centro.dpd,
    dominios: [...new Set([...centro.dominios.map(d => d.toLowerCase()), ...extra])],
    urlPublica: url.replace(/\/+$/, '') || null,
    remitente: env.NUBERU_REMITENTE || 'Nuberu <nuberu@shiftia.es>',
    resendKey: env.RESEND_API_KEY || null,
    confirmarCorreo: env.CONFIRMAR_CORREO !== '0',   // doble opt-in: el boletín no sale por correo hasta confirmar la dirección
    // por defecto pensados para una demo con público en la misma wifi (comparten IP)
    limites: {
      altasIP: entero(env.LIMITE_ALTAS_IP, 100), altasHora: entero(env.LIMITE_ALTAS_HORA, 300),
      boletinesPersona: entero(env.LIMITE_BOLETINES_PERSONA, 6), boletinesDia: entero(env.LIMITE_BOLETINES_DIA, 300),
      trabajosSimultaneos: entero(env.LIMITE_TRABAJOS_SIMULTANEOS, 4), enlacesPersona: 3,
    },
  };
}
