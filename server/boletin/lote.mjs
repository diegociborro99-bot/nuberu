// Cola de peticiones a la IA que se envían juntas en un lote (Message Batches API: mitad de precio, respuesta en minutos
// u horas). La usa la preparación de madrugada del envío de los lunes. Las peticiones que llegan seguidas se juntan;
// cuando el lote termina, cada una recibe su mensaje. Si algo no sale (error, caducidad o la hora límite), la petición
// falla con ErrorLote y la IA la repite en directo (ia.mjs).
export class ErrorLote extends Error {}

/**
 * @param o.cliente   cliente de Anthropic (messages.batches)
 * @param o.reunir    ms sin peticiones nuevas antes de enviar el lote
 * @param o.maxEspera ms como mucho desde la primera petición en cola
 * @param o.sondeo    ms entre consultas del estado del lote
 * @param o.limite    instante (ms) a partir del cual no se espera más: se cancela y se sigue en directo
 */
export function crearLote({ cliente, reunir = 20_000, maxEspera = 180_000, sondeo = 30_000, limite = null, registro = console, ahora = () => Date.now() }) {
  let cola = [], primero = 0, temporizador = null, n = 0;
  const fuera = () => limite != null && ahora() >= limite;
  const esperar = ms => new Promise(r => setTimeout(r, ms));
  const estado = { lotes: 0, peticiones: 0 };

  function programar() {
    clearTimeout(temporizador);
    primero ||= ahora();
    temporizador = setTimeout(() => { const grupo = cola; cola = []; primero = 0; procesar(grupo); }, Math.max(0, Math.min(reunir, primero + maxEspera - ahora())));
  }

  async function procesar(grupo) {
    const pendientes = new Map(grupo.map(p => [p.id, p]));
    const fallar = motivo => { for (const p of pendientes.values()) p.reject(new ErrorLote(motivo)); pendientes.clear(); };
    let lote;
    try {
      lote = await cliente.messages.batches.create({ requests: grupo.map(p => ({ custom_id: p.id, params: p.params })) });
      estado.lotes++; estado.peticiones += grupo.length;
    } catch (e) { return fallar(`no se ha podido crear el lote (${e.message})`); }
    let errores = 0;
    for (;;) {
      if (fuera()) {
        await cliente.messages.batches.cancel(lote.id).catch(() => {});
        registro.warn(`Lote ${lote.id} sin terminar a la hora límite: se cancela y ${pendientes.size} peticiones siguen en directo.`);
        return fallar('fuera de plazo');
      }
      await esperar(sondeo);
      try { if ((await cliente.messages.batches.retrieve(lote.id)).processing_status === 'ended') break; errores = 0; }
      catch (e) { if (++errores >= 5) return fallar(`no se puede consultar el lote (${e.message})`); }
    }
    try {
      for await (const r of await cliente.messages.batches.results(lote.id)) {
        const p = pendientes.get(r.custom_id);
        if (!p) continue;
        pendientes.delete(r.custom_id);
        if (r.result.type === 'succeeded') p.resolve(r.result.message);
        else p.reject(new ErrorLote(`petición del lote: ${r.result.type}${r.result.error?.type ? ` (${r.result.error.type})` : ''}`));
      }
    } catch (e) { return fallar(`no se han podido leer los resultados (${e.message})`); }
    fallar('sin resultado en el lote');
  }

  return {
    estado,
    /** Pone la petición en la cola del próximo lote y devuelve el mensaje de la respuesta. */
    pedir(params) {
      if (fuera()) return Promise.reject(new ErrorLote('fuera de plazo'));
      return new Promise((resolve, reject) => { cola.push({ id: `p${++n}`, params, resolve, reject }); programar(); });
    },
  };
}
