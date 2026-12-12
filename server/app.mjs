// Servidor HTTP de Nuberu (sin framework): sirve la página y la API de suscripción, genera los boletines
// en segundo plano (con una cola para no saturar PubMed ni la IA) y aplica los límites de la demo pública.
import { randomUUID, randomBytes, randomInt, createHash, timingSafeEqual } from 'node:crypto';
import { validarAlta, validarCambios, validarCorreo, validarPerfil, ErrorHttp } from './validacion.mjs';
import { componerCorreo } from './boletin/correo.mjs';
import { semanaISO } from './semana.mjs';
import { enlaces } from './enlaces.mjs';
import { informeCostes } from './costes.mjs';
import { paginaAdmin } from './admin.mjs';
import { calendario } from './boletin/fechas.mjs';
import { paginaVoto } from './voto.mjs';
import { informeValoraciones } from './costes.mjs';

const MAX_CUERPO = 16 * 1024, HORA = 3600e3, CODIGO_MIN = 15, CODIGO_INTENTOS = 5;
const SEGURIDAD = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');   // 1×1 transparente
// sin NUBERU_URL, solo se usa el Host de la petición si es local o de red privada (pruebas en el portátil o la wifi)
const HOST_LOCAL = /^(localhost|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|\[::1\])(:\d+)?$/;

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

// las suscripciones anteriores a la confirmación del correo no tienen el campo: cuentan como confirmadas
const confirmada = s => s.confirmada !== false;
const publica = s => ({ email: s.email, prof: s.prof, especialidad: s.especialidad, temas: s.temas, nivel: s.nivel, activa: s.activa, confirmada: confirmada(s),
  motivo: s.motivo || null, estrellas: (s.semanas || []).length });
// lo interno del boletín (de quién es y cuánto costó) no sale de la API
const sinInterno = b => { if (!b) return null; const { suscripcionId, coste, ...resto } = b; return resto; };
// usuario y contraseña del panel: misma forma Unicode (una «ñ» puede llegar como un carácter o como n + tilde) y sin espacios sobrantes
const huella = s => createHash('sha256').update(String(s).normalize('NFC').trim()).digest();

export function crearApp({ config, almacen, ia, agenda = null, crearBoletin, enviarBoletin, enviarCodigo, enviarConfirmacion, pagina, paginaPonencia = null, png, iconos = {}, registro = console, ahora = Date.now }) {
  const trabajos = new Map(), ventanas = new Map(), cola = [], sesiones = new Map(), codigos = new Map(), trabajosAdmin = new Map();
  let activos = 0;

  // ventana deslizante en memoria: true si cabe una más
  function cabe(clave, max, ms = HORA) {
    const ahora = Date.now(), l = (ventanas.get(clave) || []).filter(t => ahora - t < ms);
    if (l.length >= max) { ventanas.set(clave, l); return false; }
    l.push(ahora); ventanas.set(clave, l); return true;
  }
  setInterval(() => {
    const t = Date.now(); for (const [k, l] of ventanas) if (!l.some(x => t - x < HORA)) ventanas.delete(k);
    for (const [k, caduca] of sesiones) if (caduca <= ahora()) sesiones.delete(k);
    for (const [k, c] of codigos) if (c.caduca <= ahora()) codigos.delete(k);
  }, 10 * 60e3).unref();

  // detrás del proxy (Railway), la última entrada de X-Forwarded-For es la que añade el proxy: las anteriores las pone el cliente
  const ipDe = req => String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean).pop() || req.socket.remoteAddress || '?';
  const baseDe = req => {
    if (config.urlPublica) return config.urlPublica;
    const host = String(req.headers.host || '');
    return HOST_LOCAL.test(host) ? `${String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim()}://${host}` : null;
  };
  // el token llega en la cabecera X-Nuberu-Token (la web), en el cuerpo o, desde los enlaces del correo, en la dirección
  const tokenDe = (req, url, cuerpo) => req.headers['x-nuberu-token'] || cuerpo?.t || url.searchParams.get('t');
  const suscripcionDe = t => { const s = typeof t === 'string' && almacen.porToken(t); if (!s) throw new ErrorHttp(404, 'Suscripción no encontrada.'); return s; };

  /* ---------- cola de generación ---------- */
  function avisarPosiciones() { cola.forEach((t, i) => { t.detalle = { posicion: i + 1 }; }); }
  function bombear() {
    while (activos < config.limites.trabajosSimultaneos && cola.length) { const t = cola.shift(); activos++; ejecutar(t).finally(() => { activos--; bombear(); }); }
    avisarPosiciones();
  }
  async function ejecutar(t) {
    const s = t.suscripcion;
    try {
      const b = await crearBoletin(t.perfil, { progreso: (fase, detalle) => { t.fase = fase; t.detalle = detalle || null; } });
      almacen.guardarBoletin(b, s.id);
      t.boletinId = b.id; t.fase = 'enviando'; t.detalle = null;
      if (!s.activa) t.envio = { ok: false, error: 'Se ha dado de baja mientras se preparaba: no se envía.' };
      else if (!t.base) t.envio = { ok: false, error: 'Falta NUBERU_URL: no se envían enlaces con una dirección desconocida.' };
      else if (!confirmada(s)) {
        // sin confirmar, el boletín solo se ve en la web; por correo sale el enlace de confirmación (como mucho 3 por hora)
        t.envio = { ok: true, confirmacion: true };
        if (enviarConfirmacion && cabe(`confirmar:${s.id}`, config.limites.enlacesPersona)) {
          try { const r = await enviarConfirmacion(s, enlaces(t.base, s.token, b.id)); if (!r.ok) t.envio = { ok: false, error: r.error, confirmacion: true }; }
          catch (e) { registro.error(`Confirmación fallida: ${e.message}`); t.envio = { ok: false, error: 'No se ha podido enviar el correo de confirmación.', confirmacion: true }; }
        }
      } else t.envio = await enviarYMarcar(b, s, t.base);
      t.estado = 'listo'; t.fase = 'listo';
    } catch (e) {
      registro.error(`Generación fallida: ${e.stack || e.message}`);
      t.estado = 'error'; t.error = 'No se ha podido generar el boletín.';
    }
  }
  async function enviarYMarcar(b, s, base) {
    try {
      const r = await enviarBoletin(b, s, enlaces(base, s.token, b.id));
      if (r.ok) almacen.marcarEnviado(b.id, semanaISO());
      return r;
    } catch (e) { registro.error(`Envío fallido: ${e.message}`); return { ok: false, error: 'No se ha podido enviar el correo.' }; }
  }

  /* ---------- volver a entrar con un código por correo ---------- */
  // código de 6 cifras, de un solo uso, 15 minutos y 5 intentos; uno nuevo anula el anterior; como mucho 3 por hora y persona
  async function mandarCodigo(s, base) {
    if (!cabe(`codigo:${s.id}`, config.limites.enlacesPersona)) throw new ErrorHttp(429, 'Ya te he enviado varios códigos. Revisa tu correo (también el correo no deseado) o espera un rato.');
    const codigo = String(randomInt(0, 1e6)).padStart(6, '0');
    codigos.set(s.id, { huella: huella(codigo), caduca: ahora() + CODIGO_MIN * 60e3, intentos: 0 });
    if (!enviarCodigo) return;
    let r;
    try { r = await enviarCodigo(s, codigo, base); } catch (e) { r = { ok: false, error: e.message }; }
    if (!r?.ok) { registro.error(`Código por correo: ${r?.error}`); throw new ErrorHttp(502, 'No he podido enviarte el código. Prueba en un momento.'); }
  }
  // dirección confirmada (enlace del correo o código): sale por correo el boletín que ya se vio en la web (si no se envió)
  function confirmar(s, base) {
    almacen.actualizar(s, { confirmada: true, activa: true });
    const b = s.ultimoBoletin && almacen.boletin(s.ultimoBoletin);
    if (b && !b.enviado && base) enviarYMarcar(b, s, base);
  }

  /* ---------- botones de la demo del panel: trabajos en segundo plano que la página consulta ---------- */
  function trabajoAdmin(tipo, fn) {
    for (const [k, t] of trabajosAdmin) if (Date.now() - t.creado > HORA) trabajosAdmin.delete(k);
    const t = { id: randomUUID(), tipo, estado: 'en-curso', fase: 'cola', creado: Date.now(), html: null, envio: null, error: null };
    trabajosAdmin.set(t.id, t);
    Promise.resolve().then(() => fn(t)).then(() => { t.estado = 'listo'; t.fase = 'listo'; })
      .catch(e => { registro.error(`Demo (${tipo}): ${e.stack || e.message}`); t.estado = 'error'; t.error = e.message || 'No se ha podido completar.'; });
    return t;
  }

  /** Comprueba los límites y pone el boletín en la cola. Devuelve el trabajo. */
  function lanzar(s, base) {
    const enCurso = [...trabajos.values()].find(t => t.suscripcionId === s.id && t.estado === 'en-curso');
    if (enCurso) return enCurso;
    if (!cabe(`b:${s.id}`, config.limites.boletinesPersona)) throw new ErrorHttp(429, 'Ha generado demasiados boletines en la última hora. Pruebe más tarde.');
    if (almacen.contarBoletinHoy() > config.limites.boletinesDia) throw new ErrorHttp(429, 'Se ha alcanzado el límite diario de boletines de la demo. Vuelva mañana.');
    for (const [id, t] of trabajos) if (t.estado !== 'en-curso' && Date.now() - t.creado > HORA) trabajos.delete(id);
    const t = { id: randomUUID(), suscripcionId: s.id, suscripcion: s, base, estado: 'en-curso', fase: 'cola', detalle: null, creado: Date.now(),
      perfil: { especialidad: s.especialidad, prof: s.prof, temas: [...s.temas], nivel: s.nivel } };
    trabajos.set(t.id, t); cola.push(t); bombear();
    return t;
  }

  async function rutear(req, res) {
    const url = new URL(req.url, 'http://x'), ruta = url.pathname, m = req.method;

    // con la demo de la ponencia, la portada es la demo (sin pedir correo) y la web de alta está en /alta;
    // los enlaces del correo (?t=…, también los ya enviados) y el ensayo (?ensayo) siguen llegando a la portada: al alta
    const portada = ruta === '/' || ruta === '/index.html';
    if (m === 'GET' && portada && paginaPonencia && ['t', 'accion', 'ensayo'].some(k => url.searchParams.has(k))) {
      return responder(res, 302, '', { location: `/alta${url.search}` });
    }
    if (m === 'GET' && (portada && !paginaPonencia || ['/alta', '/alta/', '/alta.html'].includes(ruta))) {
      // los enlaces del correo (?t=…&accion=…) solo abren la página: el cambio lo pide la página con JavaScript
      // solo la puede enmarcar el propio sitio: la ponencia la enseña dentro de un móvil (modo ensayo)
      return responder(res, 200, pagina(), { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "frame-ancestors 'self'" });
    }
    if (m === 'GET' && paginaPonencia && (portada || ['/ponencia', '/ponencia/', '/ponencia.html'].includes(ruta))) {
      // demo interactiva de la ponencia: estática, no toca la API ni los datos de nadie
      return responder(res, 200, paginaPonencia(), { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "frame-ancestors 'none'" });
    }
    if (m === 'GET' && ruta === '/salud') return responder(res, 200, 'ok');
    // «¿Te ha servido?» desde el correo: la página no vota al abrirse; su JavaScript manda el voto (con el token de la dirección)
    if (m === 'GET' && ruta === '/voto') return responder(res, 200, paginaVoto(), { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "frame-ancestors 'none'", 'x-robots-tag': 'noindex' });
    const ap = m === 'GET' && ruta.match(/^\/e\/([\w-]+)\/([\w-]+)\.gif$/);
    if (ap) {
      // imagen del correo: si se carga, se ha abierto el boletín esa semana (la estrella). Responde igual pase lo que pase.
      const s = almacen.porToken(ap[1]), b = almacen.boletin(ap[2]);
      if (s && b && b.suscripcionId === s.id) almacen.registrarApertura(s, semanaISO());
      res.writeHead(200, { ...SEGURIDAD, 'content-type': 'image/gif', 'cache-control': 'no-store, private' });
      return res.end(GIF);
    }
    const ics = m === 'GET' && ruta.match(/^\/api\/fechas\/([a-f0-9]{12})\.ics$/);
    if (ics) {
      // «Añadir al calendario»: la fecha (pública) como evento de día completo
      const f = agenda?.buscar(ics[1]);
      if (!f) throw new ErrorHttp(404, 'Fecha no encontrada.');
      res.writeHead(200, { ...SEGURIDAD, 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="nuberu-${f.id}.ics"`, 'cache-control': 'no-store' });
      return res.end(calendario(f, { ahora: new Date(ahora()) }));
    }
    if (m === 'GET' && ruta === '/correo/nuberu.png' && png) { res.writeHead(200, { ...SEGURIDAD, 'content-type': 'image/png', 'cache-control': 'public, max-age=604800' }); return res.end(png); }
    // iconos del correo: solo los de la lista (nada de rutas libres)
    const icono = m === 'GET' && ruta.match(/^\/correo\/iconos\/([a-z-]+)\.png$/);
    if (icono && Object.hasOwn(iconos, icono[1])) { res.writeHead(200, { ...SEGURIDAD, 'content-type': 'image/png', 'cache-control': 'public, max-age=604800' }); return res.end(iconos[icono[1]]); }
    if (m === 'GET' && ruta === '/api/estado') return responder(res, 200, { ok: true, ia: !!ia, correo: !!config.resendKey, dominios: config.dominios, admin: !!config.admin });
    if (ruta === '/admin' || ruta.startsWith('/api/admin/')) {
      // panel de gasto, solo para quien administra: usuario y contraseña (variables de entorno) → sesión con caducidad
      if (!config.admin) throw new ErrorHttp(404, 'No encontrado.');
      if (m === 'GET' && ruta === '/admin') return responder(res, 200, paginaAdmin(), { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "frame-ancestors 'none'", 'x-robots-tag': 'noindex' });
      if (m === 'POST' && ruta === '/api/admin/sesion') {
        const c = await leerCuerpo(req);
        if (!cabe(`admin:${ipDe(req)}`, 10)) throw new ErrorHttp(429, 'Demasiados intentos. Pruebe dentro de una hora.');
        const usuario = timingSafeEqual(huella(c.usuario ?? ''), huella(config.admin.usuario)), clave = timingSafeEqual(huella(c.contrasena ?? ''), huella(config.admin.contrasena));
        if (!(usuario && clave)) throw new ErrorHttp(401, 'Usuario o contraseña incorrectos.');
        const token = randomBytes(32).toString('base64url'), caduca = ahora() + config.admin.horas * HORA;
        sesiones.set(token, caduca);
        return responder(res, 200, { token, caduca: new Date(caduca).toISOString() });
      }
      const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      if (m === 'POST' && ruta === '/api/admin/salir') { await leerCuerpo(req, { json: false }); sesiones.delete(token); return responder(res, 200, { ok: true }); }
      if (!(sesiones.get(token) > ahora())) { sesiones.delete(token); throw new ErrorHttp(401, 'Sesión caducada o no válida. Vuelve a entrar.'); }
      if (m === 'GET' && ruta === '/api/admin/costes') {
        // las valoraciones, solo de correos confirmados: sin buzón del hospital no hay votos que cuenten
        const confirmadas = new Set(almacen.suscripciones().filter(confirmada).map(s => s.id));
        return responder(res, 200, { ...informeCostes(almacen.gastos(), { cambio: config.cambioEUR }), valoraciones: informeValoraciones(almacen.boletines().filter(b => confirmadas.has(b.suscripcionId)), { ahora: ahora() }) });
      }
      if (m === 'POST' && ruta === '/api/admin/vista') {
        // el correo de cualquier perfil, generado como uno de verdad pero sin guardarlo en nadie ni contar como abierto
        const perfil = validarPerfil(await leerCuerpo(req)), base = baseDe(req) || 'https://nuberu.invalid';
        const t = trabajoAdmin('vista', async t => {
          const b = await crearBoletin(perfil, { progreso: f => { t.fase = f; } });
          almacen.contarGenerado();   // gasta IA como uno de verdad: cuenta en «por boletín» del panel
          t.html = componerCorreo(b, { email: 'vista-previa@nuberu', semanas: [] }, { ...enlaces(base, 'vista-previa', b.id), apertura: '' }, { hospital: config.hospital }).html;
        });
        return responder(res, 202, { trabajo: t.id });
      }
      if (m === 'POST' && ruta === '/api/admin/enviar') {
        // el boletín de la semana, ya, a una suscripción activa y confirmada (cuenta como el de esta semana)
        const c = await leerCuerpo(req), s = almacen.porEmail(validarCorreo(c.email, config.dominios));
        if (!s) throw new ErrorHttp(404, 'No hay ninguna suscripción con ese correo.');
        if (!s.activa) throw new ErrorHttp(409, 'Esa suscripción está dada de baja.');
        if (!confirmada(s)) throw new ErrorHttp(409, 'Ese correo aún no está confirmado: no se le envía nada hasta que lo confirme.');
        const base = baseDe(req);
        if (!base) throw new ErrorHttp(400, 'Falta NUBERU_URL: los enlaces del correo no tendrían dirección.');
        const t = trabajoAdmin('enviar', async t => {
          const b = { ...(await crearBoletin({ especialidad: s.especialidad, prof: s.prof, temas: [...s.temas], nivel: s.nivel }, { progreso: f => { t.fase = f; } })), semana: semanaISO() };
          almacen.guardarBoletin(b, s.id);
          // mientras se generaba, pudo darse de baja: entonces no se le envía
          if (!s.activa || !confirmada(s)) throw new Error('Se ha dado de baja mientras se preparaba: no se le envía.');
          t.fase = 'enviando';
          t.envio = await enviarYMarcar(b, s, base);
          if (!t.envio.ok) throw new Error(t.envio.error || 'No se ha podido enviar el correo.');
        });
        return responder(res, 202, { trabajo: t.id });
      }
      const demo = m === 'GET' && ruta.match(/^\/api\/admin\/(vista|enviar)\/([\w-]+)$/);
      if (demo) {
        const t = trabajosAdmin.get(demo[2]);
        if (!t || t.tipo !== demo[1]) throw new ErrorHttp(404, 'Trabajo no encontrado.');
        return responder(res, 200, { estado: t.estado, fase: t.fase, html: t.html, envio: t.envio, error: t.error });
      }
      throw new ErrorHttp(404, 'No encontrado.');
    }

    if (m === 'POST' && ruta === '/api/suscripciones') {
      const c = await leerCuerpo(req);
      const datos = validarAlta(c, config.dominios);
      if (!cabe(`ip:${ipDe(req)}`, config.limites.altasIP)) throw new ErrorHttp(429, 'Demasiadas altas desde esta conexión. Pruebe más tarde.');
      if (!cabe('altas', config.limites.altasHora)) throw new ErrorHttp(429, 'Hay muchas altas a la vez. Pruebe en unos minutos.');
      const base = baseDe(req), existente = almacen.porEmail(datos.email);
      if (existente) {
        // no se da el token a quien solo conoce el correo: se le manda a ese correo un código para entrar
        await mandarCodigo(existente, base);
        return responder(res, 202, { existente: true, codigo: true, mensaje: 'Ese correo ya está suscrito. Te he enviado un código para entrar en tus preferencias.' });
      }
      const ahora = new Date().toISOString();
      const s = almacen.crearSuscripcion({ id: randomUUID(), token: randomBytes(24).toString('base64url'), ...datos, activa: true, confirmada: !config.confirmarCorreo, motivo: null, creada: ahora, actualizada: ahora, ultimoBoletin: null });
      let trabajo = null, aviso = null;
      try { trabajo = lanzar(s, base).id; } catch (e) { if (e.status !== 429) throw e; aviso = e.message; }
      return responder(res, 201, { token: s.token, suscripcion: publica(s), trabajo, aviso });
    }
    if (m === 'POST' && ruta === '/api/acceso') {
      // ¿ya suscrito? Entonces se manda un código a ese correo; si no, la web sigue con el alta
      const c = await leerCuerpo(req), email = validarCorreo(c.email, config.dominios);
      if (!cabe(`acceso:${ipDe(req)}`, config.limites.altasIP)) throw new ErrorHttp(429, 'Demasiados intentos desde esta conexión. Pruebe más tarde.');
      const s = almacen.porEmail(email);
      if (!s) return responder(res, 200, { existente: false });
      await mandarCodigo(s, baseDe(req));
      return responder(res, 200, { existente: true, mensaje: 'Te he enviado un código a tu correo. Escríbelo aquí para entrar en tus preferencias.' });
    }
    if (m === 'POST' && ruta === '/api/acceso/verificar') {
      const c = await leerCuerpo(req);
      if (!cabe(`verificar:${ipDe(req)}`, 60)) throw new ErrorHttp(429, 'Demasiados intentos desde esta conexión. Pruebe más tarde.');
      const s = almacen.porEmail(validarCorreo(c.email, config.dominios)), e = s && codigos.get(s.id);
      if (!e || e.caduca <= ahora()) { if (s) codigos.delete(s.id); throw new ErrorHttp(400, 'El código ha caducado o ya no vale. Pide otro.'); }
      if (e.intentos >= CODIGO_INTENTOS) { codigos.delete(s.id); throw new ErrorHttp(429, 'Demasiados intentos. Pide un código nuevo.'); }
      e.intentos++;
      if (!timingSafeEqual(huella(String(c.codigo ?? '').replace(/\D/g, '')), e.huella)) {
        const quedan = CODIGO_INTENTOS - e.intentos;
        throw new ErrorHttp(400, quedan ? `Código incorrecto. Te ${quedan === 1 ? 'queda 1 intento' : `quedan ${quedan} intentos`}.` : 'Código incorrecto. Pide un código nuevo.');
      }
      codigos.delete(s.id);
      if (!confirmada(s)) confirmar(s, baseDe(req));   // el código llega a ese correo: también lo confirma
      return responder(res, 200, { token: s.token, suscripcion: publica(s) });
    }
    if (m === 'GET' && ruta === '/api/suscripcion') {
      const s = suscripcionDe(tokenDe(req, url));
      return responder(res, 200, { suscripcion: publica(s), boletin: sinInterno(s.ultimoBoletin && almacen.boletin(s.ultimoBoletin)) });
    }
    if (m === 'PATCH' && ruta === '/api/suscripcion') {
      const c = await leerCuerpo(req), s = suscripcionDe(tokenDe(req, url, c));
      almacen.actualizar(s, validarCambios(c, s));
      return responder(res, 200, { suscripcion: publica(s) });
    }
    const accion = m === 'POST' && ruta.match(/^\/api\/suscripcion\/(baja|alta|motivo|confirmar)$/)?.[1];
    if (accion) {
      const c = await leerCuerpo(req), s = suscripcionDe(tokenDe(req, url, c));
      if (accion === 'baja') almacen.actualizar(s, { activa: false, motivo: null });
      if (accion === 'alta') almacen.actualizar(s, { activa: true, motivo: null });
      if (accion === 'motivo') almacen.actualizar(s, { motivo: String(c.motivo || '').slice(0, 80) || null });
      if (accion === 'confirmar' && !confirmada(s)) confirmar(s, baseDe(req));
      return responder(res, 200, { suscripcion: publica(s) });
    }
    if (ruta === '/api/baja-un-clic') {
      const t = url.searchParams.get('t') || '';
      // abierta en el navegador (gestores sin baja en un clic): lleva a la página, que pide confirmarla
      if (m === 'GET') return responder(res, 303, '', { location: `/?t=${encodeURIComponent(t)}&accion=baja` });
      if (m === 'POST') {
        // RFC 8058: el gestor de correo hace POST a la dirección de List-Unsubscribe
        await leerCuerpo(req, { json: false });
        almacen.actualizar(suscripcionDe(t), { activa: false });
        return responder(res, 200, 'Baja confirmada. No recibirá más boletines de Nuberu.');
      }
    }
    if (m === 'POST' && ruta === '/api/boletines') {
      const c = await leerCuerpo(req), s = suscripcionDe(tokenDe(req, url, c));
      if (!s.activa) throw new ErrorHttp(409, 'La suscripción está dada de baja.');
      return responder(res, 202, { trabajo: lanzar(s, baseDe(req)).id });
    }
    let id;
    if (m === 'GET' && (id = ruta.match(/^\/api\/trabajos\/([\w-]+)$/)?.[1])) {
      const s = suscripcionDe(tokenDe(req, url)), tr = trabajos.get(id);
      if (!tr || tr.suscripcionId !== s.id) throw new ErrorHttp(404, 'Trabajo no encontrado.');
      return responder(res, 200, { estado: tr.estado, fase: tr.fase, detalle: tr.detalle, error: tr.error || null, envio: tr.envio || null,
        boletin: tr.estado === 'listo' ? sinInterno(almacen.boletin(tr.boletinId)) : null });
    }
    if (m === 'POST' && (id = ruta.match(/^\/api\/boletines\/([\w-]+)\/voto$/)?.[1])) {
      const c = await leerCuerpo(req), t = tokenDe(req, url, c), s = typeof t === 'string' && almacen.porToken(t), b = almacen.boletin(id);
      if (!s || !b || b.suscripcionId !== s.id) throw new ErrorHttp(404, 'Boletín no encontrado.');
      if (!Number.isInteger(c.n) || c.n < 0 || c.n >= (b.items || []).length || (c.v !== 1 && c.v !== -1)) throw new ErrorHttp(400, 'Valoración no válida.');
      if (!cabe(`voto:${s.id}`, 300)) throw new ErrorHttp(429, 'Demasiadas valoraciones seguidas. Prueba en un rato.');
      almacen.votar(b.id, c.n, c.v);
      return responder(res, 200, { ok: true });
    }
    if (m === 'POST' && (id = ruta.match(/^\/api\/boletines\/([\w-]+)\/visto$/)?.[1])) {
      const c = await leerCuerpo(req), s = suscripcionDe(tokenDe(req, url, c)), b = almacen.boletin(id);
      if (!b || b.suscripcionId !== s.id) throw new ErrorHttp(404, 'Boletín no encontrado.');
      return responder(res, 200, { estrellas: almacen.registrarApertura(s, semanaISO()) });
    }
    if (m === 'GET' && (id = ruta.match(/^\/api\/boletines\/([\w-]+)$/)?.[1])) {
      const t = tokenDe(req, url), s = typeof t === 'string' && almacen.porToken(t), b = almacen.boletin(id);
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
