// Envío automático de los lunes (p. 4 del proyecto: «cada lunes a las 8:00»). Cada minuto se comprueba la hora de Madrid:
//   · lunes de 4:00 a 8:00 → se preparan los boletines de la semana en lote (a mitad de precio), con hora límite 7:45;
//     lo que el lote no haya resuelto para entonces se pide en directo (lote.mjs);
//   · desde el lunes a las 8:00 → se envían. Si el servidor estaba parado, salen en cuanto vuelve, si aún es lunes o
//     martes; más tarde ya no (un boletín atrasado a mitad de semana molesta más que ayuda): se espera al lunes siguiente.
// Solo a suscripciones activas y confirmadas, y una vez por semana y persona: quien ya recibió un boletín esa semana
// (al darse de alta o al confirmar) no recibe otro. Si un envío falla, se reintenta cada 15 minutos, hasta 3 veces.
import { semanaISO } from './semana.mjs';

const DIAS = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Día de la semana (lunes = 1), hora y minuto en la zona dada. */
export function horaLocal(fecha, zona = 'Europe/Madrid') {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zona, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(fecha).map(x => [x.type, x.value]));
  return { dia: DIAS[p.weekday], hora: +p.hour, minuto: +p.minute };
}

const perfil = s => ({ especialidad: s.especialidad, prof: s.prof, temas: [...s.temas], nivel: s.nivel });
const mismoPerfil = (b, s) => b.especialidad === s.especialidad && b.prof === s.prof && b.nivel === s.nivel && b.temas.join('|') === s.temas.join('|');

/**
 * @param o.preparar (perfiles, { limite }) → boletines (o null) en el mismo orden: generación en lote
 * @param o.generar  perfil → boletín: generación en directo
 * @param o.enviar   (boletín, suscripción) → { ok, error }
 */
export function crearSemanal({ almacen, preparar, generar, enviar, ahora = () => new Date(), registro = console,
  horaPreparar = 4, horaEnvio = 8, intentos = 3, reintento = 15 * 60e3, concurrencia = 4, hastaDia = 2 }) {
  let ocupado = null, preparada = null;

  async function ronda() {
    const t = ahora(), { dia, hora, minuto } = horaLocal(t), semana = semanaISO(t);
    const enviando = dia > 1 || hora >= horaEnvio;
    if (dia > hastaDia || (dia === 1 && hora < horaPreparar)) return;
    const toca = almacen.suscripciones().filter(s => s.activa && s.confirmada !== false && s.ultimaSemana !== semana
      && !(s.envioSemanal?.semana === semana && (s.envioSemanal.intentos >= intentos || +t - s.envioSemanal.ultimo < reintento)));
    if (!toca.length) return;
    const preparado = s => { const b = s.ultimoBoletin && almacen.boletin(s.ultimoBoletin); return b && b.semana === semana && !b.enviado && mismoPerfil(b, s) ? b : null; };

    if (!enviando) {
      if (preparada === semana) return;
      preparada = semana;
      const faltan = toca.filter(s => !preparado(s));
      if (!faltan.length) return;
      const limite = new Date(+t + ((horaEnvio * 60 - 15) - (hora * 60 + minuto)) * 60e3 - t.getSeconds() * 1e3 - t.getMilliseconds());
      registro.log(`Semana ${semana}: preparando ${faltan.length} boletines en lote (hasta las ${horaEnvio - 1}:45).`);
      const boletines = await preparar(faltan.map(perfil), { limite });
      faltan.forEach((s, i) => { if (boletines[i]) almacen.guardarBoletin({ ...boletines[i], semana }, s.id); });
      return;
    }

    let enviados = 0, i = 0;
    const yaNo = s => s.ultimaSemana === semana || !s.activa || s.confirmada === false;
    const uno = async s => {
      if (yaNo(s)) return;
      let b = preparado(s);
      try {
        if (!b) { b = { ...(await generar(perfil(s))), semana }; almacen.guardarBoletin(b, s.id); }
        if (yaNo(s)) return;   // mientras se generaba: enviado desde el panel, baja…
        const r = await enviar(b, s);
        if (!r.ok) throw new Error(r.error || 'envío fallido');
        almacen.marcarEnviado(b.id, semana); enviados++;
      } catch (e) {
        const previo = s.envioSemanal?.semana === semana ? s.envioSemanal.intentos : 0;
        almacen.actualizar(s, { envioSemanal: { semana, intentos: previo + 1, ultimo: +t } });
        registro.error(`Boletín semanal de la suscripción ${s.id} no enviado (intento ${previo + 1} de ${intentos}): ${e.message}`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrencia, toca.length) }, async () => { while (i < toca.length) await uno(toca[i++]); }));
    if (enviados) registro.log(`Semana ${semana}: ${enviados} boletines enviados.`);
  }

  return {
    /** Una comprobación; si ya hay una en marcha (p. ej., esperando al lote), se espera a esa. */
    comprobar() {
      ocupado ||= ronda().catch(e => registro.error(`Envío semanal: ${e.stack || e.message}`)).finally(() => { ocupado = null; });
      return ocupado;
    },
    /** Comprueba ahora y luego cada minuto. Devuelve la función para pararlo. */
    iniciar(cada = 60e3) {
      this.comprobar();
      const id = setInterval(() => this.comprobar(), cada); id.unref?.();
      return () => clearInterval(id);
    },
  };
}
