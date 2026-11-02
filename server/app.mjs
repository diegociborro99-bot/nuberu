// Servidor HTTP de Nuberu (sin framework): sirve la página y la API de suscripción, lanza la generación
// de boletines en segundo plano y aplica los límites de la demo.
import { randomUUID, randomBytes } from 'node:crypto';
import { validarAlta, validarCambios, ErrorHttp } from './validacion.mjs';

const MAX_CUERPO = 16 * 1024, HORA = 3600e3;
const SEGURIDAD = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };

function responder(res, status, cuerpo, cabeceras = {}) {
  const json = typeof cuerpo !== 'string';
  res.writeHead(status, { ...SEGURIDAD, 'content-type': json ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...cabeceras });
  res.end(json ? JSON.stringify(cuerpo) : cuerpo);
}

async function leerCuerpo(req, { json = true } = {}) {
  let tam = 0; const trozos = [];
  for await (const t of req) { tam += t.length; if (tam > MAX_CUERPO) throw new ErrorHttp(413, 'Petición demasiado grande.'); trozos.push(t); }
  if (!json) return null;
  try { const v = JSON.parse(Buffer.concat(trozos).toString('utf8') || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch {}
  throw new ErrorHttp(400, 'Petición no válida.');
}

const publica = s => ({ email: s.email, prof: s.prof, especialidad: s.especialidad, temas: s.temas, nivel: s.nivel, activa: s.activa, motivo: s.motivo || null });
const sinInterno = b => { if (!b) return null; const { suscripcionId, ...resto } = b; return resto; };

export function crearApp({ config, almacen, ia, crearBoletin, enviarBoletin, pagina, png, registro = console }) {
  const trabajos = new Map(), ventanas = new Map();

  // ventana deslizante en memoria: true si cabe una más
  function cabe(clave, max, ms = HORA) {
    const ahora = Date.now(), l = (ventanas.get(clave) || []).filter(t => ahora - t < ms);
    ventanas.set(clave, l);
    if (l.length >= max) return false;
    l.push(ahora); return true;
  }
  const ipDe = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '?';
  const baseDe = req => config.urlPublica || `${String(req.headers['x-forwarded-proto'] || 'http').split(',')[0]}://${req.headers.host}`;
  const enlaces = (base, t, boletinId) => {
    const web = `${base}/?t=${t}`;
    return { base, web, masComplejo: `${web}&accion=mas-complejo`, masSencillo: `${web}&accion=mas-sencillo`, anadirTema: `${web}&accion=anadir-tema`,
      preferencias: `${web}&accion=preferencias`, baja: `${web}&accion=baja`, pregunta: `${web}&accion=pregunta&b=${boletinId}`, bajaUnClic: `${base}/api/baja-un-clic?t=${t}` };
  };
  const suscripcionDe = t => { const s = typeof t === 'string' && almacen.porToken(t); if (!s) throw new ErrorHttp(404, 'Suscripción no encontrada.'); return s; };

  /** Comprueba los límites y lanza la generación y el envío en segundo plano. Devuelve el trabajo o un error. */
  function lanzar(s, base) {
    const enCurso = [...trabajos.values()].find(t => t.suscripcionId === s.id && t.estado === 'en-curso');
    if (enCurso) return enCurso;
    if (!cabe(`b:${s.id}`, config.limites.boletinesPersona)) throw new ErrorHttp(429, 'Ha generado demasiados boletines en la última hora. Pruebe más tarde.');
    if (almacen.contarBoletinHoy() > config.limites.boletinesDia) throw new ErrorHttp(429, 'Se ha alcanzado el límite diario de boletines de la demo. Vuelva mañana.');
    for (const [id, t] of trabajos) if (Date.now() - t.creado > HORA) trabajos.delete(id);
    const t = { id: randomUUID(), suscripcionId: s.id, estado: 'en-curso', fase: 'cola', detalle: null, creado: Date.now() };
    trabajos.set(t.id, t);
    const perfil = { especialidad: s.especialidad, prof: s.prof, temas: [...s.temas], nivel: s.nivel };
    (async () => {
      try {
        const b = await crearBoletin(perfil, { progreso: (fase, detalle) => { t.fase = fase; t.detalle = detalle || null; } });
        almacen.guardarBoletin(b, s.id);
        t.boletinId = b.id; t.fase = 'enviando';
        try { t.envio = await enviarBoletin(b, s, enlaces(base, s.token, b.id)); }
        catch (e) { registro.error(`Envío fallido: ${e.message}`); t.envio = { ok: false, error: 'No se ha podido enviar el correo.' }; }
        t.estado = 'listo'; t.fase = 'listo';
      } catch (e) {
        registro.error(`Generación fallida: ${e.stack || e.message}`);
        t.estado = 'error'; t.error = 'No se ha podido generar el boletín.';
      }
    })();
    return t;
  }

  async function rutear(req, res) {
    const url = new URL(req.url, 'http://x'), ruta = url.pathname, m = req.method, t = url.searchParams.get('t');

    if (m === 'GET' && (ruta === '/' || ruta === '/index.html')) {
      // los enlaces del correo (?t=…&accion=…) solo abren la página: el cambio lo pide la página con JavaScript,
      // así los escáneres de enlaces del correo corporativo no dan de baja a nadie
      return responder(res, 200, pagina(), { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "frame-ancestors 'none'" });
    }
    if (m === 'GET' && ruta === '/salud') return responder(res, 200, 'ok');
    if (m === 'GET' && ruta === '/correo/nuberu.png' && png) { res.writeHead(200, { ...SEGURIDAD, 'content-type': 'image/png', 'cache-control': 'public, max-age=604800' }); return res.end(png); }
    if (m === 'GET' && ruta === '/api/estado') return responder(res, 200, { ok: true, ia: !!ia, correo: !!config.resendKey, dominios: config.dominios });

    if (m === 'POST' && ruta === '/api/suscripciones') {
      const c = await leerCuerpo(req);
      const datos = validarAlta(c, config.dominios);
      if (!cabe(`ip:${ipDe(req)}`, config.limites.altasIP)) throw new ErrorHttp(429, 'Demasiadas altas desde esta conexión. Pruebe más tarde.');
      let s = almacen.porEmail(datos.email);
      const ahora = new Date().toISOString();
      if (s) almacen.actualizar(s, { ...datos, activa: true, motivo: null });
      else s = almacen.crearSuscripcion({ id: randomUUID(), token: randomBytes(24).toString('base64url'), ...datos, activa: true, motivo: null, creada: ahora, actualizada: ahora, ultimoBoletin: null });
      let trabajo = null, aviso = null;
      try { trabajo = lanzar(s, baseDe(req)).id; } catch (e) { if (e.status !== 429) throw e; aviso = e.message; }
      return responder(res, 201, { token: s.token, suscripcion: publica(s), trabajo, aviso });
    }
    if (m === 'GET' && ruta === '/api/suscripcion') {
      const s = suscripcionDe(t);
      return responder(res, 200, { suscripcion: publica(s), boletin: sinInterno(s.ultimoBoletin && almacen.boletin(s.ultimoBoletin)) });
    }
    if (m === 'PATCH' && ruta === '/api/suscripcion') {
      const c = await leerCuerpo(req), s = suscripcionDe(c.t);
      almacen.actualizar(s, validarCambios(c, s));
      return responder(res, 200, { suscripcion: publica(s) });
    }
    const accion = m === 'POST' && ruta.match(/^\/api\/suscripcion\/(baja|alta|motivo)$/)?.[1];
    if (accion) {
      const c = await leerCuerpo(req), s = suscripcionDe(c.t);
      if (accion === 'baja') almacen.actualizar(s, { activa: false, motivo: null });
      if (accion === 'alta') almacen.actualizar(s, { activa: true, motivo: null });
      if (accion === 'motivo') almacen.actualizar(s, { motivo: String(c.motivo || '').slice(0, 80) || null });
      return responder(res, 200, { suscripcion: publica(s) });
    }
    if (m === 'POST' && ruta === '/api/baja-un-clic') {
      // RFC 8058: el gestor de correo hace POST a la dirección de List-Unsubscribe
      await leerCuerpo(req, { json: false });
      almacen.actualizar(suscripcionDe(t), { activa: false });
      return responder(res, 200, 'Baja confirmada. No recibirá más boletines de Nuberu.');
    }
    if (m === 'POST' && ruta === '/api/boletines') {
      const c = await leerCuerpo(req), s = suscripcionDe(c.t);
      if (!s.activa) throw new ErrorHttp(409, 'La suscripción está dada de baja.');
      return responder(res, 202, { trabajo: lanzar(s, baseDe(req)).id });
    }
    let id;
    if (m === 'GET' && (id = ruta.match(/^\/api\/trabajos\/([\w-]+)$/)?.[1])) {
      const s = suscripcionDe(t), tr = trabajos.get(id);
      if (!tr || tr.suscripcionId !== s.id) throw new ErrorHttp(404, 'Trabajo no encontrado.');
      return responder(res, 200, { estado: tr.estado, fase: tr.fase, detalle: tr.detalle, error: tr.error || null, envio: tr.envio || null,
        boletin: tr.estado === 'listo' ? sinInterno(almacen.boletin(tr.boletinId)) : null });
    }
    if (m === 'GET' && (id = ruta.match(/^\/api\/boletines\/([\w-]+)$/)?.[1])) {
      const s = typeof t === 'string' && almacen.porToken(t), b = almacen.boletin(id);
      if (!s || !b || b.suscripcionId !== s.id) throw new ErrorHttp(404, 'Boletín no encontrado.');
      return responder(res, 200, { boletin: sinInterno(b) });
    }
    throw new ErrorHttp(404, 'No encontrado.');
  }

  return async (req, res) => {
    try { await rutear(req, res); }
    catch (e) {
      if (!e.status) registro.error(e.stack || e.message);
      if (!res.headersSent) responder(res, e.status || 500, { error: e.status ? e.message : 'Error interno.' });
      else res.end();
    }
  };
}
