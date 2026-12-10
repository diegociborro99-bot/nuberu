/* Nuberu · modo conectado. Si la página la sirve el servidor de Nuberu (npm start), el alta se guarda,
   el boletín se genera de verdad (PubMed y fuentes fiables + IA) y llega por correo; los botones del correo
   abren esta página con ?t=…&accion=… y es ella la que aplica el cambio (la baja, con un clic de confirmación).
   Abierta como archivo (sin servidor),
   la interfaz sigue funcionando como prototipo. El build concatena este archivo después de app.js. */
const ONLINE = { activo: false, ia: false, correo: false };
const CLAVE_TOKEN = 'nuberu.t';
const FRASES = { cola: 'Voy a por tus novedades…', buscando: 'Buscando en PubMed y en fuentes fiables…', eligiendo: 'Eligiendo las mejores para ti…',
  resumiendo: 'Resumiéndolas a tu nivel…', enviando: 'Te lo envío al correo…' };
const PASOS = ['buscando', 'eligiendo', 'resumiendo', 'enviando'];
let sondeo = null, vuelta = 0, cambios = Promise.resolve();
const vistos = new Set();   // boletines ya contados como abiertos en esta sesión (la estrella)

// el token viaja en una cabecera, no en la dirección (así no queda en los registros de los proxies)
async function api(metodo, ruta, cuerpo) {
  const headers = {};
  if (cuerpo) headers['content-type'] = 'application/json';
  if (S.token) headers['x-nuberu-token'] = S.token;
  const op = { method: metodo, headers, body: cuerpo ? JSON.stringify(cuerpo) : undefined };
  if (window.AbortSignal && AbortSignal.timeout) op.signal = AbortSignal.timeout(20000);
  let r;
  try { r = await fetch(ruta, op); } catch (e) { throw new Error('No se ha podido conectar con Nuberu. Revisa la conexión.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || 'No se ha podido completar la operación.'); e.status = r.status; throw e; }
  return d;
}
// el token va en la sesión del navegador (no en localStorage): en un ordenador compartido no queda guardado
function guardarToken(t) { try { if (t) sessionStorage.setItem(CLAVE_TOKEN, t); else sessionStorage.removeItem(CLAVE_TOKEN); } catch (e) {} }
function leerToken() { try { return sessionStorage.getItem(CLAVE_TOKEN); } catch (e) { return null; } }
function olvidarSesion() { clearTimeout(sondeo); vuelta++; Object.assign(S, { token: null, boletin: null, generando: null, inicio: 0, confirmada: true, estrellas: 0 }); guardarToken(null); pintarEstrellas(); }
function aplicarSuscripcion(s) { Object.assign(S, { email: s.email, prof: s.prof, spec: s.especialidad, topics: [...s.temas], level: s.nivel, subscribed: s.activa, reason: s.motivo, confirmada: s.confirmada !== false, estrellas: s.estrellas || 0 }); pintarEstrellas(); }

/* ---------- la estrella: una por cada semana que se abre el boletín (solo la ve cada persona) ---------- */
function pintarEstrellas() {
  $('#insignia').hidden = !(ONLINE.activo && S.estrellas > 0);
  // la insignia ocupa siempre su sitio (invisible sin estrellas): así no cambia el alto de la cabecera ya medida
  const e = $('#screen .estrella'); if (e) { e.innerHTML = `${ICON.star}${Number(S.estrellas) || 0}`; e.classList.toggle('vacia', !S.estrellas); }
}
function contarVisto(b) {
  if (!b || !S.token || vistos.has(b.id)) return;
  vistos.add(b.id);
  api('POST', `/api/boletines/${encodeURIComponent(b.id)}/visto`, {}).then(d => {
    const nueva = d.estrellas > S.estrellas; S.estrellas = d.estrellas; pintarEstrellas();
    if (nueva) { const i = $('#insignia'); anim(i, [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.25)', opacity: 1, offset: .6 }, { transform: 'scale(1)' }], { duration: 650, easing: 'cubic-bezier(.34,1.56,.64,1)' }); }
  }).catch(() => {});
}

/** Al arrancar: ¿hay servidor? ¿se llega desde un enlace del correo? Devuelve { accion, b } o null (empezar por el alta). */
async function conectar() {
  if (ENSAYO || !/^https?:$/.test(location.protocol)) return null;   // en ensayo, como sin servidor: nada se guarda
  try {
    const e = await api('GET', '/api/estado');
    Object.assign(ONLINE, { activo: true, ia: !!e.ia, correo: !!e.correo });
    $('#adminLink').hidden = !e.admin;   // botón del panel de gasto: solo si el servidor lo tiene configurado
    if (Array.isArray(e.dominios) && e.dominios.length) DOMAINS.splice(0, DOMAINS.length, ...e.dominios);
  } catch (e) { return null; }
  const qs = new URLSearchParams(location.search), t = qs.get('t') || leerToken(), enlace = { accion: qs.get('accion'), b: qs.get('b') };
  // se quita el token de la barra de direcciones (y no viaja como Referer a las fuentes)
  if (qs.has('t') || qs.has('accion')) { ['t', 'accion', 'b'].forEach(k => qs.delete(k)); history.replaceState(null, '', location.pathname + (qs.toString() ? `?${qs}` : '') + location.hash); }
  if (!t) return null;
  try {
    S.token = t;
    const d = await api('GET', '/api/suscripcion');
    guardarToken(t); aplicarSuscripcion(d.suscripcion); S.boletin = d.boletin;
    return enlace;
  } catch (e) { S.token = null; guardarToken(null); return null; }
}

function entrarConEnlace({ accion, b }) {
  if (accion === 'baja') {
    // se pide un clic: los filtros del correo corporativo abren los enlaces (algunos, con JavaScript) y no deben dar de baja a nadie
    if (!S.subscribed) { go('bye'); say('Ya estabas de baja. Si cambias de idea, aquí me tienes.'); return; }
    go('prefs'); say('¿Te das de baja? Confírmalo con «Darse de baja».');
    setTimeout(() => { const b = $('#unsub'); b.classList.remove('llamada'); void b.offsetWidth; b.classList.add('llamada'); }, 700);
    return;
  }
  if (accion === 'confirmar') {
    go('done');
    if (S.confirmada) { say('Tu correo ya estaba confirmado. ¡Todo en orden!'); return; }
    api('POST', '/api/suscripcion/confirmar', {}).then(d => {
      aplicarSuscripcion(d.suscripcion); renderDone(); layout();
      toast('¡Correo confirmado! Te he enviado tu primer boletín.');
      setTimeout(() => { hop(true); happy(); confetti(); say('¡Confirmado! Ya lo tienes en tu correo.'); }, 400);
    }).catch(e => toast(e.message));
    return;
  }
  if (!S.subscribed) { go('bye'); say('Ahora mismo no recibes el boletín. ¿Te vuelves a apuntar?'); return; }
  if (accion === 'mas-complejo' || accion === 'mas-sencillo') {
    const d = accion === 'mas-complejo' ? 1 : -1, nl = clamp(S.level + d, 0, 2);
    go('prefs');
    if (nl === S.level) { say(d > 0 ? '¡Ya estás en Tormenta, el nivel máximo!' : '¡Ya estás en Orbayu, lo más sencillo!'); return; }
    S.level = nl; sincronizar({ nivel: nl }); renderPrefs(); computeFit('prefs'); layout();
    toast(`Nivel cambiado a ${LEVELS[nl].n}. Se aplicará en el próximo boletín.`); say(LEVELS[nl].say);
    return;
  }
  if (accion === 'anadir-tema') { startEdit('topics'); go('topics'); say('¿Qué tema añadimos?'); return; }
  if (accion === 'preferencias') { go('prefs'); say('Aquí mandas tú.'); return; }
  go('done');
  if (accion === 'pregunta') setTimeout(() => abrirPregunta(b), 700);
  else say('¡Hola de nuevo! Aquí tienes tu último boletín.');
}

/* ---------- guardar cambios en el servidor ---------- */
// los cambios se envían en orden, uno detrás de otro (dos toques rápidos no llegan al revés)
function enOrden(fn) { cambios = cambios.then(fn).catch(e => toast(e.message)); return cambios; }
function sincronizar(datos) {
  if (!ONLINE.activo || !S.token) return;
  enOrden(() => api('PATCH', '/api/suscripcion', datos));
}
function sincronizarEstado(accion, extra) {
  if (!ONLINE.activo || !S.token) return;
  enOrden(() => api('POST', `/api/suscripcion/${accion}`, extra || {}));
}

/* ---------- alta y generación ---------- */
async function suscribirOnline() {
  const btn = $('#subscribe'); if (btn.disabled) return;
  btn.disabled = true; buzz(8); say('Un segundo, que te apunto…');
  try {
    const r = await api('POST', '/api/suscripciones', { email: S.email, consentimiento: true, prof: S.prof, especialidad: S.spec, temas: S.topics, nivel: S.level });
    if (r.existente) { abrirCodigo(S.email); return; }
    S.token = r.token; guardarToken(r.token); S.subscribed = true; S.boletin = null; S.confirmada = r.suscripcion.confirmada !== false;
    buzz([10, 30, 10, 30, 20]);
    if (r.trabajo) { S.generando = { fase: 'cola' }; seguirTrabajo(r.trabajo); }
    go('done');
    setTimeout(() => { hop(true); happy(); confetti(); say(r.trabajo ? '¡Apuntado! Voy a por tus primeras novedades…' : (r.aviso || '¡Hecho! Te escribo el lunes.')); }, 380);
  } catch (e) { toast(e.message); shake(); buzz(30); say('Uy, no he podido apuntarte. Prueba otra vez.'); }
  finally { btn.disabled = false; }
}

/* ---------- volver a entrar con un código (correo ya suscrito) ---------- */
/** Pregunta al servidor por el correo: si ya está suscrito, le llega un código y se pasa a escribirlo. Devuelve true en ese caso. */
async function accesoOnline(email) {
  const r = await api('POST', '/api/acceso', { email });
  if (!r.existente) return false;
  abrirCodigo(email);
  return true;
}
function abrirCodigo(email) {
  S.email = email; S.codigoPara = email; forced = null;
  $('#sub-code').innerHTML = `Te he enviado un código de 6 cifras a <b>${esc(email)}</b>. Escríbelo para entrar en tus preferencias.`;
  $('#codigo').value = ''; $('#codeField').classList.remove('error');
  $('#codeHint').classList.remove('err'); $('#codeHint').textContent = CODE_HINT;
  go('code'); wink(); buzz(10);
  setTimeout(() => say('¡Ya nos conocíamos! Te he mandado un código al correo.'), 380);
  setTimeout(() => { if (S.step === 'code') $('#codigo').focus({ preventScroll: true }); }, 750);
}
const CODE_HINT = $('#codeHint').textContent;
function falloCodigo(msg) {
  const f = $('#codeField'); f.classList.remove('error'); void f.offsetWidth; f.classList.add('error');
  $('#codeHint').textContent = msg; $('#codeHint').classList.add('err'); shake(); buzz(30);
}
$('#codigo').addEventListener('input', () => { $('#codeField').classList.remove('error'); $('#codeHint').classList.remove('err'); $('#codeHint').textContent = CODE_HINT; });
$('#p-code').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('#p-code button[type=submit]'); if (btn.disabled) return;
  const codigo = $('#codigo').value.replace(/\D/g, '');
  if (codigo.length !== 6) { falloCodigo('El código tiene 6 cifras: cópialo del correo.'); say('Son 6 cifras, mira el correo.'); return; }
  btn.disabled = true;
  try {
    const r = await api('POST', '/api/acceso/verificar', { email: S.codigoPara, codigo });
    S.token = r.token; guardarToken(r.token);
    const d = await api('GET', '/api/suscripcion');
    aplicarSuscripcion(d.suscripcion); S.boletin = d.boletin;
    $('#codigo').blur(); go('prefs');
    happy(); hop(); buzz([10, 30, 10]);
    setTimeout(() => say('¡Hola de nuevo! Cambia lo que quieras: se guarda al momento.'), 380);
  } catch (err) { falloCodigo(err.message); say('Ese código no me vale.'); }
  finally { btn.disabled = false; }
});
$('#codeResend').addEventListener('click', async () => {
  buzz(8);
  try { await api('POST', '/api/acceso', { email: S.codigoPara }); toast('Te he enviado un código nuevo. El anterior ya no vale.'); }
  catch (err) { toast(err.message); }
});
$('#codeOther').addEventListener('click', () => { buzz(6); go('email'); say('¿Con qué correo entramos?'); });

/** ¿Las preferencias actuales son distintas de las del último boletín? Entonces «Ver el próximo boletín» genera uno nuevo. */
function boletinDesfasado() {
  const b = S.boletin;
  return !!b && (b.nivel !== S.level || b.especialidad !== S.spec || b.temas.join('|') !== S.topics.join('|'));
}
function etiquetaVerBoletin() { $('#toPreview').textContent = ONLINE.activo && boletinDesfasado() ? 'Ver el próximo boletín' : 'Ver el boletín'; }

async function generarSiguiente() {
  if (S.generando) { go('done'); say('Ya estoy preparándolo…'); return; }
  try {
    await cambios;
    const r = await api('POST', '/api/boletines', {});
    S.generando = { fase: 'cola' }; seguirTrabajo(r.trabajo);
    buzz(8); go('done'); say('Te preparo el próximo boletín con tus cambios…');
  } catch (e) { toast(e.message); say('Ahora mismo no puedo prepararlo.'); }
}

function seguirTrabajo(id) {
  clearTimeout(sondeo);
  const mia = ++vuelta, vigente = () => mia === vuelta;
  S.generando = S.generando || { fase: 'cola' }; S.inicio = 0;
  if (S.step === 'done') renderPreview();
  const limite = Date.now() + 10 * 60e3;
  const terminar = ok => { S.generando = null; weather(-1); if (S.step === 'done') { renderPreview(); layout(); } if (!ok) { shake(); say('Uy, no he podido preparar el boletín. Prueba otra vez en un momento.'); } };
  const paso = async () => {
    if (!vigente()) return;
    let d;
    try { d = await api('GET', `/api/trabajos/${encodeURIComponent(id)}`); }
    catch (e) { if (!vigente()) return; if (e.status === 404 || Date.now() > limite) terminar(false); else sondeo = setTimeout(paso, 1500); return; }
    if (!vigente()) return;
    if (d.estado === 'en-curso') {
      const antes = S.generando && S.generando.fase;
      S.generando = { fase: d.fase, detalle: d.detalle };
      if (d.fase !== antes && FRASES[d.fase]) { say(FRASES[d.fase]); if (d.fase === 'buscando') weather(0); }
      if (S.step === 'done') renderPreview();
      sondeo = Date.now() > limite ? (terminar(false), null) : setTimeout(paso, 700);
      return;
    }
    if (d.estado !== 'listo') { terminar(false); return; }
    S.boletin = d.boletin; S.inicio = 0; terminar(true);
    hop(true); happy(); buzz([10, 30, 10]);
    const e = d.envio || {};
    say(e.confirmacion ? '¡Aquí lo tienes! Confirma tu correo para recibirlo cada lunes.'
      : e.ok && !e.simulado ? `¡Listo! Te lo he enviado a ${S.email}.` : e.ok ? '¡Listo! Aquí lo tienes (sin correo configurado, queda en el buzón de pruebas).' : 'Aquí lo tienes. El correo no ha podido salir, pero lo puedes leer aquí.');
  };
  sondeo = setTimeout(paso, 400);
}

/* ---------- el boletín real en el móvil de la vista previa ---------- */
const POR_PAGINA = 3;   // como mucho; en el móvil caben menos a tamaño de lectura y se ajusta al hueco
const fuenteCorta = f => String(f || '').replace(/^PubMed · .*/, 'PubMed');
function fechaBoletin(iso) {
  const d = new Date(iso);
  const s = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  return `${s.charAt(0).toUpperCase()}${s.slice(1)} · ${d.toTimeString().slice(0, 5)}`;
}
function renderPreviewReal(cuantas) {
  const sc = $('#screen');
  $('#previewBox .cap').textContent = S.generando ? 'Preparando tu boletín' : 'Tu boletín de esta semana';
  if (S.generando) {
    const i = Math.max(0, PASOS.indexOf(S.generando.fase)), det = S.generando.detalle;
    const pos = S.generando.fase === 'cola' && det && det.posicion;
    const textos = [pos ? `En cola: ${pos === 1 ? 'eres la siguiente persona' : `${pos - 1} por delante`}` : 'Buscando en PubMed y fuentes fiables', 'Eligiendo las mejores para ti', `Resumiendo a nivel ${LEVELS[S.level].n}${det && det.total ? ` · ${det.hechos}/${det.total}` : ''}`, 'Enviándolo a tu correo'];
    sc.innerHTML = `<div class="notch"></div><div class="ml-top"><div class="ml-head">${MINI_CLOUD}<div><b>Nuberu semanal</b><span>Preparando tu boletín…</span></div></div></div>
      <div class="ml-gen" role="status"><ol>${textos.map((t, k) => `<li class="${k < i ? 'ok' : k === i ? 'on' : ''}"><span class="dot">${k < i ? ICON.check : ''}</span>${esc(t)}</li>`).join('')}</ol>
      <p>Nuberu está leyendo las novedades de esta semana para ti.</p></div>`;
    return;
  }
  const b = S.boletin, k = b.items.length, porPag = clamp(cuantas || POR_PAGINA, 1, POR_PAGINA);
  const ini = Math.min(S.inicio || 0, k - 1), fin = Math.min(k, ini + porPag);
  const nEsp = b.items.filter(n => n.grupo === 'especialidad').length, esp = esc(nice(b.especialidad));
  const sig = Math.min(k, fin + porPag), rango = fin + 1 === sig ? `${sig}` : `${fin + 1}–${sig}`;
  sc.innerHTML = `<div class="notch"></div>
    <div class="ml-top"><div class="ml-head">${MINI_CLOUD}<div><b>Nuberu semanal <i class="estrella${S.estrellas ? '' : ' vacia'}" title="Una estrella por cada semana que abres tu boletín">${ICON.star}${Number(S.estrellas) || 0}</i></b><span>${fechaBoletin(b.creado)}</span></div>${(b.fechas || []).length ? `<button type="button" class="ml-cal" data-act="fechas" aria-label="Fechas para ti: ${b.fechas.length}">${ICON.cal}${b.fechas.length}<em>${b.fechas.length === 1 ? 'fecha' : 'fechas'}</em></button>` : ''}</div>
    <div class="ml-hi">¡Hola! Esta semana te traigo <b>${k} novedades</b>${nEsp < k ? `: ${nEsp} de ${esp} y ${k - nEsp} de tus temas.` : ` de ${esp}.`}</div>
    <div class="ml-tags"><span>Nivel: ${LEVELS[b.nivel].n}</span>${b.temas.slice(0, 1).map(x => `<span class="o">${esc(x)}</span>`).join('')}${b.temas.length > 1 ? `<span class="o">+${b.temas.length - 1} temas</span>` : ''}</div></div>
    <div class="ml-list real">${b.items.slice(ini, fin).map((n, j) => `<div class="news" role="button" tabindex="0" data-leer="${ini + j}" aria-label="Leer: ${esc(n.titular)}">
      <div class="m"><i class="${n.grupo !== 'especialidad' ? 'o' : ''}">${esc(n.etiqueta)}</i><em>${esc(n.tipo)} · ${esc(fuenteCorta(n.fuente))} · ${n.minutos} min${n.bajado && !n.sinIA ? ` · <span class="bajada" title="La fuente no da para ${LEVELS[S.boletin.nivel].n}">${LEVELS[n.nivel].n}</span>` : ''}</em></div>
      <b>${esc(n.titular)}</b><p>${esc(n.resumen)}</p><div class="src">${n.sinIA ? 'Texto de la fuente, sin resumir · ' : ''}Leer más${ICON.arrow}</div></div>`).join('')}</div>
    <div class="ml-bottom">${k > porPag ? `<button type="button" class="ml-more" data-act="mas">${fin < k ? `Ver más · ${rango} de ${k}${ICON.arrow}` : `Volver al principio${ICON.restart}`}</button>` : ''}
    ${b.pregunta ? `<button type="button" class="ml-quiz" data-act="quiz">${ICON.bolt}Pregunta relámpago<span class="largo">: ¿te atreves?</span></button>` : ''}
    <div class="ml-btns ml-pulse">
      <button type="button" data-act="up" ${S.level === 2 ? 'disabled style="opacity:.5"' : ''}>${ICON.up}Más complejo</button>
      <button type="button" data-act="down" ${S.level === 0 ? 'disabled style="opacity:.5"' : ''}>${ICON.down}Más sencillo</button>
      <button type="button" class="o" data-act="add">${ICON.plus}Añadir tema</button></div>
    <div class="ml-foot">${b.modo === 'ia' ? 'Resúmenes generados con IA a partir de las fuentes enlazadas.' : 'Esta semana, textos de las fuentes sin resumir.'}<br class="largo"> <button type="button" data-act="unsub">Darte de baja</button></div></div>`;
  // si la cabecera no da para todo, el botón de fechas se queda en icono y número (la fecha del boletín no se parte)
  const cab = $('#screen .ml-head > div'), cal = $('#screen .ml-cal');
  if (cal && cab && cab.scrollWidth > cab.clientWidth + 1) cal.classList.add('corta');
  // solo noticias enteras: si no caben todas a tamaño de lectura (móvil), se pinta de nuevo con las que caben
  const lista = $('#screen .ml-list'), entra = c => c.offsetTop + c.offsetHeight <= lista.clientHeight + 1;
  const caben = $$('.news', lista).filter(entra).length;
  if (!cuantas && lista.clientHeight && caben < porPag) { renderPreviewReal(Math.max(1, caben)); return; }
  // si ni una cabe entera (móvil bajo o textos largos encima), su resumen se recorta a dos líneas y, si hace falta, a una
  sc.classList.remove('apretado', 'muy');
  const alguna = () => $$('.news', lista).some(entra);
  if (lista.clientHeight && !alguna()) { sc.classList.add('apretado'); if (!alguna()) sc.classList.add('muy'); }
  S.porPagina = porPag;
  contarVisto(b);
  $$('#screen [data-act]').forEach(x => x.addEventListener('click', () => previewAction(x.dataset.act)));
  $$('#screen [data-leer]').forEach(x => {
    const abrir = () => abrirNoticia(b.items[+x.dataset.leer]);
    x.addEventListener('click', abrir);
    x.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } });
  });
}
function pasarPagina() {
  const sig = (S.inicio || 0) + (S.porPagina || POR_PAGINA);
  S.inicio = sig < S.boletin.items.length ? sig : 0; renderPreview();
  anim($('#screen .ml-list'), [{ opacity: 0, transform: 'translateX(18px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
}

/* ---------- hoja de lectura y pregunta relámpago ---------- */
const enlaceSeguro = u => (/^https?:\/\//i.test(u || '') ? u : null);
function abrirNoticia(n) {
  if (!n) return;
  const u = enlaceSeguro(n.url);
  $('#notaSheet').innerHTML = `<div class="nm"><span class="tag ${n.grupo !== 'especialidad' ? 'o' : ''}">${esc(n.etiqueta)}</span><span>${esc(n.tipo)} · ${esc(n.fuente)}${n.fecha ? ` · ${esc(n.fecha.split('-').reverse().join('/'))}` : ''}</span></div>
    <h3 id="t-nota">${esc(n.titular)}</h3><p class="cuerpo">${esc(n.resumen)}</p>
    ${n.sinIA ? '<p class="fine">Texto original de la fuente, sin resumir.</p>' : `<p class="fine">Resumen generado con IA a partir ${n.textoCompleto ? 'del artículo completo en acceso abierto' : 'de la fuente'}, a nivel ${LEVELS[Number.isInteger(n.nivel) ? n.nivel : S.boletin ? S.boletin.nivel : S.level].n}${n.bajado ? ` (la fuente no da para ${LEVELS[Math.min(2, (Number.isInteger(n.nivel) ? n.nivel : 1) + 1)].n})` : ''}. Nuberu informa, no prescribe.</p>`}
    ${puedeVotar(n) ? `<div class="voto" role="group" aria-label="¿Te ha servido?"><span>¿Te ha servido?</span>${[[1, `${ICON.thumbUp}Sí`], [-1, `${ICON.thumbDown}No`]].map(([v, t]) => `<button type="button" class="vt${n.voto === v ? ' on' : ''}" data-v="${v}" aria-pressed="${n.voto === v}">${t}</button>`).join('')}</div>` : ''}
    <div class="row">${u ? `<a class="btn primary" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Leer la fuente original</a>` : ''}<button class="btn ghost" type="button" data-close>Cerrar</button></div>`;
  $$('#notaSheet .vt').forEach(btn => btn.addEventListener('click', () => votar(n, +btn.dataset.v)));
  buzz(6); openOverlay('nota');
}
/* ---------- «¿Te ha servido?» ---------- */
const puedeVotar = n => ONLINE.activo && !!S.token && !!S.boletin && S.boletin.items.indexOf(n) >= 0;
async function votar(n, v) {
  const k = S.boletin.items.indexOf(n); if (k < 0) return;
  // los botones de esta noticia: si al volver la respuesta la hoja ya enseña otra, estos ya no están y no se toca nada
  const botones = $$('#notaSheet .vt');
  botones.forEach(b => { b.disabled = true; });
  buzz(8);
  try {
    await api('POST', `/api/boletines/${encodeURIComponent(S.boletin.id)}/voto`, { n: k, v });
    n.voto = v;
    botones.forEach(b => { const on = +b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    if (v === 1) { happy(); say('¡Me alegro! Lo tendré en cuenta.'); } else { wink(); say('Tomo nota: afinaré la próxima.'); }
  } catch (e) { toast(e.message); }
  finally { botones.forEach(b => { b.disabled = false; }); }
}
/* ---------- fechas para ti ---------- */
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const TIPO_FECHA = { congreso: 'Congreso', jornada: 'Jornada', plazo: 'Plazo', norma: 'Norma', 'dia-mundial': 'Día mundial', curso: 'Curso', oposicion: 'Oposiciones', otro: 'Fecha' };
function rotuloFecha({ inicio, fin }) {
  const p = iso => iso.split('-').map(Number), [y, m, d] = p(inicio), este = new Date().getFullYear(), anio = a => (a !== este ? ` ${a}` : '');
  if (!fin || fin === inicio) return `${d} ${MES_CORTO[m - 1]}${anio(y)}`;
  const [y2, m2, d2] = p(fin);
  return m === m2 && y === y2 ? `${d}–${d2} ${MES_CORTO[m - 1]}${anio(y)}` : `${d} ${MES_CORTO[m - 1]} – ${d2} ${MES_CORTO[m2 - 1]}${anio(y2)}`;
}
function abrirFechas() {
  const fs = ((S.boletin && S.boletin.fechas) || []).filter(f => enlaceSeguro(f.url));
  if (!fs.length) { say('Esta semana no tengo fechas para ti.'); return; }
  $('#notaSheet').innerHTML = `<div class="nm"><span class="tag">${ICON.cal}Fechas para ti</span><span>Según tu especialidad y tus temas</span></div>
    <h3 id="t-nota">Lo que viene en las próximas semanas</h3>
    <ul class="fechas">${fs.map(f => `<li><div class="fd">${esc(rotuloFecha(f))}</div><div class="fx"><em>${esc(TIPO_FECHA[f.tipo] || 'Fecha')}${f.lugar ? ` · ${esc(f.lugar)}` : ''}</em>
      <b>${esc(f.titulo)}</b>${f.porQue ? `<p>${esc(f.porQue)}</p>` : ''}
      <div class="fl"><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">Ver la fuente</a><a href="/api/fechas/${esc(f.id)}.ics">Añadir al calendario</a></div></div></li>`).join('')}</ul>
    <p class="fine">Comprobadas en su fuente. Confírmalas siempre en la web del organizador.</p>
    <div class="row"><button class="btn ghost" type="button" data-close>Cerrar</button></div>`;
  buzz(6); openOverlay('nota');
}
async function abrirPregunta(id) {
  let b = S.boletin;
  if (id && (!b || b.id !== id) && S.token) { try { b = (await api('GET', `/api/boletines/${encodeURIComponent(id)}`)).boletin; } catch (e) { b = S.boletin; } }
  const p = b && b.pregunta; if (!p) { say('Esta semana no hay pregunta relámpago.'); return; }
  const noticia = b.items.find(n => n.id === p.id);
  const sh = $('#notaSheet');
  sh.innerHTML = `<div class="nm"><span class="tag o">${ICON.bolt}Pregunta relámpago</span></div><h3 id="t-nota">${esc(p.enunciado)}</h3>
    <div class="opciones" role="group" aria-label="Opciones">${p.opciones.map((o, i) => `<button type="button" class="opc" data-i="${i}">${esc(o)}</button>`).join('')}</div>
    <p class="explica" aria-live="polite" hidden></p>
    <div class="row">${noticia ? '<button class="btn soft" type="button" id="verNoticia" hidden>Ver la noticia</button>' : ''}<button class="btn ghost" type="button" data-close>Cerrar</button></div>`;
  $$('.opc', sh).forEach(btn => btn.addEventListener('click', () => {
    const bien = +btn.dataset.i === p.correcta;
    $$('.opc', sh).forEach(x => { x.disabled = true; x.classList.toggle('ok', +x.dataset.i === p.correcta); });
    if (!bien) btn.classList.add('ko');
    const ex = $('.explica', sh); ex.hidden = false; ex.textContent = `${bien ? '¡Correcto! ' : 'Casi. '}${p.explicacion}`;
    const vn = $('#verNoticia'); if (vn) { vn.hidden = false; vn.onclick = () => { closeOverlay('nota'); setTimeout(() => abrirNoticia(noticia), 380); }; }
    if (bien) { happy(); hop(); buzz([10, 30, 10]); say('¡Bien! Eso es estar al día.'); } else { shake(); buzz(30); say('¡Casi! La próxima seguro.'); }
  }));
  openOverlay('nota');
}
