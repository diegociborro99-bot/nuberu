/* Nuberu · demo interactiva de la ponencia.
   El build la envuelve en una IIFE en modo estricto junto con datos.js (catálogos de especialidades, temas y niveles)
   y define CONFIG con el hospital y los datos de la ponencia (nuberu.config.json). No usa el servidor: funciona igual
   con doble clic sobre dist/ponencia.html.
   Navegación: flechas, Av Pág / Re Pág (mandos de presentación), espacio, Inicio / Fin, números 1–9 y 0, gestos en el
   móvil y la dirección de cada capítulo (#1 … #10). F: pantalla completa. N: modo noche. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n, dec = 0) => n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const espera = ms => new Promise(r => setTimeout(r, ms));
const params = new URLSearchParams(location.search);

const ANCHO = 1440, ALTO = 810, K_MIN = 0.7;          // escenario 16:9; por debajo de K_MIN, maquetación en flujo
const PUBMED_POR_SEG = 1.7e6 / (365 * 86400);          // 1,7 millones de referencias nuevas en 2025
const HORAS_SEMANA_AP = 627.5 * 12 / 52;                // Alper 2004: 627,5 h al mes para lo relevante en atención primaria

const ICON = {
  luna: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
  sol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  arriba: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  abajo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  mas: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  rayo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2.5L5.5 13.5h5.6l-1.1 8 8.5-11.6h-5.8z"/></svg>',
  candado: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
};
// icono de tiempo de cada nivel: 0 orbayu, 1 chaparrón, 2 tormenta (el mismo dibujo que la web de alta)
function wx(nivel) {
  const base = '<path d="M14 30h22a9 9 0 0 0 1.2-17.9A12 12 0 0 0 14.3 8.6 10.6 10.6 0 0 0 14 30z" fill="var(--surf)" stroke="#1084FC" stroke-width="3" stroke-linejoin="round"/>';
  let extra = '';
  if (nivel === 0) extra = [[17, 37, 'd'], [25, 40, 'd d2'], [33, 37, 'd d3'], [21, 44, 'd d3'], [29, 46, 'd d2']].map(([x, y, c]) => `<circle class="${c}" cx="${x}" cy="${y}" r="1.9" fill="#1084FC"/>`).join('');
  else if (nivel === 1) extra = [[18, 'd'], [26, 'd d2'], [34, 'd d3']].map(([x, c]) => `<path class="${c}" d="M${x} 35l-3 9" stroke="#1084FC" stroke-width="3" stroke-linecap="round"/>`).join('');
  else extra = '<path class="fl" d="M27 32l-7 10h6l-3 9 10-13h-6l3-6z" fill="#FF9600"/>' + [[16, 'd'], [38, 'd d2']].map(([x, c]) => `<path class="${c}" d="M${x} 35l-3 8" stroke="#1084FC" stroke-width="3" stroke-linecap="round"/>`).join('');
  return `<svg class="wx" viewBox="0 0 50 52" aria-hidden="true">${base}${extra}</svg>`;
}

const deck = $('#deck'), escena = $('#escena'), nube = $('#nube'), bocadillo = $('#bocadillo'), bocadilloTexto = $('#bocadilloTexto');
const caps = $$('.cap');
const NUM_CAP = caps.length;
deck.style.setProperty('--n', String(NUM_CAP));
// la escena nunca se desplaza: si el foco o un scrollIntoView lo intentan (overflow:hidden se puede desplazar por código), vuelve a su sitio
deck.addEventListener('scroll', () => { if (deck.scrollLeft || deck.scrollTop) deck.scrollTo(0, 0); });
let actual = 0, K = 1, MODO = 'escena';

/* ================= tema: día y noche ================= */
let noche = params.has('noche');
function tema(n) {
  noche = n;
  document.documentElement.dataset.theme = n ? 'night' : 'day';
  $('meta[name="theme-color"]').content = n ? '#071229' : '#FFFFFF';
  const b = $('#modo');
  b.innerHTML = n ? ICON.sol : ICON.luna;
  b.setAttribute('aria-pressed', String(n));
  b.setAttribute('aria-label', n ? 'Activar modo día' : 'Activar modo noche');
  // la web de alta del capítulo 10 cambia de tema sin recargarse (no se pierde lo que lleve hecho el voluntario)
  if (marco.getAttribute('src')) marco.contentWindow?.postMessage({ nuberu: 'tema', noche: n }, '*');
  if (n && !$('#cielo').children.length) {
    let h = '';
    for (let i = 0; i < 70; i++) { const s = 1 + Math.random() * 2.2; h += `<i class="estrella" style="left:${Math.random() * 100}%;top:${Math.random() * 100}%;width:${s}px;height:${s}px;animation-delay:${-Math.random() * 4}s"></i>`; }
    $('#cielo').innerHTML = h;
  }
}
$('#modo').addEventListener('click', () => { tema(!noche); saltito(); });

/* ================= escenario: escala al proyector o flujo en el móvil ================= */
function medir() {
  const W = innerWidth, H = innerHeight, k = Math.min(W / ANCHO, H / ALTO);
  MODO = k >= K_MIN ? 'escena' : 'flujo';
  deck.dataset.modo = MODO;
  K = MODO === 'escena' ? k : 1;
  if (MODO === 'escena') {
    deck.style.setProperty('--k', k.toFixed(4));
    deck.style.setProperty('--ex', `${((W - ANCHO * k) / 2).toFixed(1)}px`);
    deck.style.setProperty('--ey', `${((H - ALTO * k) / 2).toFixed(1)}px`);
  }
  deck.dataset.escala = K.toFixed(4);
  colocar(true);
  ajustarMarco();
}
let tRes;
addEventListener('resize', () => { clearTimeout(tRes); tRes = setTimeout(medir, 80); });

/* ================= mascota: viaja entre la portada, la barra y el cierre ================= */
// posición dentro del escenario sin contar transform (los capítulos se deslizan al entrar)
function caja(el) {
  let x = 0, y = 0;
  for (let e = el; e && e !== escena; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}
const esHeroe = n => MODO === 'escena' && (n === 1 || n === NUM_CAP);
function colocar(instantaneo = false) {
  if (!actual) return;
  const heroe = esHeroe(actual);
  const sitio = heroe ? $(`.sitio-nube[data-sitio="${actual}"]`) : $('#barra .sitio-nube');
  const b = caja(sitio), s = Math.min(b.w / 300, b.h / 259);
  if (instantaneo) { nube.classList.add('sin-transicion'); bocadillo.classList.add('sin-transicion'); }
  nube.style.setProperty('--nx', `${(b.x + (b.w - 300 * s) / 2).toFixed(1)}px`);
  nube.style.setProperty('--ny', `${(b.y + (b.h - 259 * s) / 2).toFixed(1)}px`);
  nube.style.setProperty('--ns', s.toFixed(4));
  colocarBocadillo();
  if (instantaneo) { void nube.offsetWidth; nube.classList.remove('sin-transicion'); bocadillo.classList.remove('sin-transicion'); }
}
function colocarBocadillo() {
  if (MODO !== 'escena' || !actual) return;
  const sb = caja(esHeroe(actual) ? $(`.sitio-bocadillo[data-sitio="${actual}"]`) : $('#barra .sitio-bocadillo'));
  bocadillo.style.setProperty('--bw', `${sb.w}px`);
  bocadillo.style.setProperty('--bx', `${sb.x}px`);
  bocadillo.style.setProperty('--by', `${(sb.y + (sb.h - bocadillo.offsetHeight) / 2).toFixed(1)}px`);
}
function decir(texto) {
  if (bocadilloTexto.textContent === texto) return;
  bocadilloTexto.textContent = texto;
  bocadillo.classList.remove('pop'); void bocadillo.offsetWidth; bocadillo.classList.add('pop');
  colocarBocadillo();
}

const estruja = $('#estruja'), ojos = $('#ojos'), rayo = $('#rayo'), gotitas = $('#gotitas');
const anim = (el, kf, o) => (reduce ? null : el.animate(kf, o));
function parpadeo(doble = false) { $$('.ojo').forEach(o => anim(o, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.12)' }, { transform: 'scaleX(1)' }], { duration: 170, iterations: doble ? 2 : 1, easing: 'ease-in-out' })); }
(function bucleParpadeo() { setTimeout(() => { parpadeo(Math.random() < 0.22); bucleParpadeo(); }, 2400 + Math.random() * 3600); })();
function contento() { $$('.ojo').forEach(o => anim(o, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.5)', offset: .25 }, { transform: 'scaleX(.5)', offset: .75 }, { transform: 'scaleX(1)' }], { duration: 1100, easing: 'ease-in-out' })); }
function saltito(grande = false) {
  const h = grande ? -60 : -24;
  anim(estruja, [{ transform: 'translateY(0) scale(1,1)' }, { transform: 'translateY(0) scale(1.06,.92)', offset: .14 }, { transform: `translateY(${h}px) scale(.95,1.07)`, offset: .45 },
    { transform: 'translateY(0) scale(1.07,.91)', offset: .78 }, { transform: 'translateY(0) scale(1,1)' }], { duration: grande ? 820 : 560, easing: 'cubic-bezier(.3,.7,.3,1)' });
}
function niega() { anim(estruja, [{ transform: 'translateX(0)' }, { transform: 'translateX(-16px) rotate(-3deg)' }, { transform: 'translateX(14px) rotate(3deg)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(0)' }], { duration: 520, easing: 'ease-out' }); }
function gota(tam = 1, vel = 1) {
  if (reduce) return;
  const d = document.createElement('i'); d.className = 'gota';
  d.style.width = `${9 * tam}px`; d.style.height = `${15 * tam}px`;
  d.style.left = `${20 + Math.random() * 60}%`; d.style.top = `${70 + Math.random() * 8}%`;
  gotitas.append(d);
  d.animate([{ transform: 'translateY(0) scale(.6)', opacity: 0 }, { transform: 'translateY(14px) scale(1)', opacity: 1, offset: .15 }, { transform: `translateY(${110 + Math.random() * 60}px) scale(.9)`, opacity: 0 }],
    { duration: (800 + Math.random() * 500) * vel, easing: 'cubic-bezier(.55,0,.85,.4)' }).onfinish = () => d.remove();
}
function lluvia(n = 8) { for (let i = 0; i < n; i++) setTimeout(() => gota(), i * 90 + Math.random() * 120); }
function relampago() {
  if (reduce) return;
  $('#destello').animate([{ opacity: 0 }, { opacity: noche ? .16 : .3, offset: .1 }, { opacity: 0, offset: .3 }, { opacity: noche ? .1 : .18, offset: .45 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' });
  rayo.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)', offset: .15 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: 650, easing: 'ease-out' });
}
let tTiempo = [];
// el tiempo de cada nivel, unos segundos: orbayu, chaparrón o tormenta con relámpago
function tiempo(nivel) {
  tTiempo.forEach(clearInterval); tTiempo = [];
  if (reduce) return;
  const c = [{ cada: 380, t: .7, v: 1.5 }, { cada: 130, t: 1, v: 1 }, { cada: 65, t: 1.12, v: .8 }][nivel];
  tTiempo.push(setInterval(() => gota(c.t, c.v), c.cada));
  if (nivel === 2) { relampago(); tTiempo.push(setInterval(relampago, 1600)); }
  setTimeout(() => { tTiempo.forEach(clearInterval); tTiempo = []; }, 2800);
}
function confeti() {
  if (reduce) return;
  const r = nube.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, fx = $('#fx');
  const cols = ['#1084FC', '#FF9600', '#0A2A5E', '#6FB6FF', '#FFC266'];
  for (let i = 0; i < 56; i++) {
    const p = document.createElement('i'), s = 6 + Math.random() * 8, tipo = i % 3;
    p.className = 'fxp'; p.style.width = `${s}px`; p.style.height = `${tipo === 0 ? s * 1.5 : s}px`;
    p.style.background = noche && i % 5 === 2 ? '#fff' : cols[i % cols.length];
    p.style.borderRadius = tipo === 0 ? '50% 50% 50% 50%/62% 62% 38% 38%' : tipo === 1 ? '50%' : '3px';
    fx.append(p);
    const ang = -Math.PI / 2 + (Math.random() - .5) * Math.PI * 1.5, v = 180 + Math.random() * 280, tx = Math.cos(ang) * v, ty = Math.sin(ang) * v;
    p.animate([{ transform: `translate(${cx}px,${cy}px) scale(.4)`, opacity: 1 }, { transform: `translate(${cx + tx}px,${cy + ty}px) scale(1) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: .55 },
      { transform: `translate(${cx + tx * 1.15}px,${cy + ty + 280}px) scale(.8) rotate(${Math.random() * 720}deg)`, opacity: 0 }], { duration: 1600 + Math.random() * 700, easing: 'cubic-bezier(.2,.75,.35,1)' }).onfinish = () => p.remove();
  }
}
// los ojos siguen al puntero, con suavidad
let mira = { x: 0, y: 0 }, objetivo = { x: 0, y: 0 }, mirando = false;
addEventListener('pointermove', e => {
  if (reduce) return;
  const r = nube.getBoundingClientRect(), dx = e.clientX - (r.left + r.width * .6), dy = e.clientY - (r.top + r.height * .4), d = Math.hypot(dx, dy) || 1, f = Math.min(1, d / 420);
  objetivo = { x: dx / d * f * 16, y: dy / d * f * 12 };
  if (!mirando) { mirando = true; requestAnimationFrame(mirar); }
}, { passive: true });
function mirar() {
  mira.x += (objetivo.x - mira.x) * .14; mira.y += (objetivo.y - mira.y) * .14;
  ojos.style.transform = `translate(${mira.x.toFixed(2)}px,${mira.y.toFixed(2)}px)`;
  if (Math.abs(objetivo.x - mira.x) + Math.abs(objetivo.y - mira.y) > .1) requestAnimationFrame(mirar); else mirando = false;
}
let funI = 0;
nube.addEventListener('click', () => { saltito(true); lluvia(); contento(); decir(FUN[funI++ % FUN.length]); });

let tAviso;
function avisar(texto) {
  const a = $('#aviso'); a.textContent = texto; a.classList.add('on');
  clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('on'), 2600);
}

/* ================= navegación entre capítulos ================= */
const LINEAS = {
  1: '¡Hola! Soy Nuberu. Hoy os cuento qué voy a hacer… y qué se espera de mí.',
  2: 'Leerlo todo es imposible. Para eso estoy yo.',
  3: 'Yo me empapo de todo; a ti te llega lo que importa.',
  4: 'Elige especialidad, temas y nivel, y mira cómo cambia tu boletín.',
  5: 'Pulsa «Simular una semana» y verás cómo trabajo.',
  6: 'Toca cada parte del boletín y te cuento para qué sirve.',
  7: 'Sin fuente, no hay noticia. Así de sencillo.',
  8: 'Esto es lo que tengo que demostrar. ¡Reto aceptado!',
  9: 'Paso a paso, sin tormentas.',
  10: '¡Apúntate de mentirijilla! En modo ensayo no guardo nada.',
  11: '¿Me dejas llegar a tu correo el lunes?',
};
const ENTRAR = {}, SALIR = {};
$('#puntos').innerHTML = caps.map((c, i) => `<button type="button" data-ir="${i + 1}" aria-label="${i + 1}. ${esc(c.dataset.titulo)}" title="${i + 1}. ${esc(c.dataset.titulo)}"><i></i></button>`).join('');
$$('#puntos button').forEach(b => b.addEventListener('click', () => ir(+b.dataset.ir)));
$('#sig').addEventListener('click', () => ir(actual + 1));
$('#ant').addEventListener('click', () => ir(actual - 1));
const vistos = new Set();

function ir(n, { instantaneo = false } = {}) {
  n = clamp(Math.round(n) || 1, 1, NUM_CAP);
  if (n === actual) return;
  const dir = n > actual ? 1 : -1, viejo = caps[actual - 1], nuevo = caps[n - 1];
  if (viejo) {
    SALIR[actual]?.();
    viejo.style.setProperty('--x', `${-60 * dir}px`);
    viejo.classList.remove('on'); viejo.inert = true;
  }
  nuevo.style.transition = 'none';
  nuevo.style.setProperty('--x', instantaneo ? '0px' : `${60 * dir}px`);
  void nuevo.offsetWidth;
  nuevo.style.transition = '';
  nuevo.classList.add('on'); nuevo.inert = false; nuevo.scrollTop = 0;
  actual = n; vistos.add(n);
  deck.dataset.actual = String(n);
  history.replaceState(null, '', `#${n}`);
  $$('#puntos button').forEach((b, i) => { b.classList.toggle('visto', vistos.has(i + 1)); if (i + 1 === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  $('#cuenta').textContent = `${String(n).padStart(2, '0')} / ${NUM_CAP}`;
  $('#ant').disabled = n === 1; $('#sig').disabled = n === NUM_CAP;
  const t = $('#cabTitulo'); t.textContent = n > 1 ? nuevo.dataset.titulo : ''; t.classList.toggle('on', n > 1);
  colocar(instantaneo);
  decir(LINEAS[n]);
  if (!instantaneo) saltito(esHeroe(n));
  ENTRAR[n]?.();
}
addEventListener('hashchange', () => ir(parseInt(location.hash.slice(1), 10)));
// flechas dentro de un grupo de opciones: siguiente o anterior
const FLECHAS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
  const t = e.target, k = e.key;
  // el mando de presentaciones (Av Pág / Re Pág) manda siempre, aunque el foco esté en un control
  if (k === 'PageDown' || k === 'PageUp') { e.preventDefault(); ir(actual + (k === 'PageDown' ? 1 : -1)); return; }
  if (t.closest?.('input,textarea,select,[contenteditable]')) return;   // escribiendo o moviendo un control, las teclas son suyas
  if ((k === ' ' || k === 'Enter') && t.closest?.('button,a')) return;
  // con el teclado en un grupo de opciones (radio o pestañas), las flechas eligen la vecina, como manda ARIA;
  // si el ponente la pulsó con el ratón (sin foco visible), siguen pasando de capítulo
  const opcion = t.closest?.('[role=radio],[role=tab]'), grupo = opcion?.closest('[role=radiogroup],[role=tablist]');
  if (grupo && k in FLECHAS && opcion.matches(':focus-visible')) {
    const todas = $$('[role=radio],[role=tab]', grupo).filter(b => !b.disabled && b.offsetParent);
    const vecina = todas[(todas.indexOf(opcion) + FLECHAS[k] + todas.length) % todas.length];
    e.preventDefault(); vecina.click();
    // algunos grupos se vuelven a pintar al elegir: el foco, a la opción elegida
    (vecina.isConnected ? vecina : $('[aria-checked="true"],[aria-selected="true"]', grupo))?.focus();
    return;
  }
  let n = null;
  if (k === 'ArrowRight' || k === ' ') n = actual + 1;
  else if (k === 'ArrowLeft') n = actual - 1;
  else if (k === 'Home') n = 1;
  else if (k === 'End') n = NUM_CAP;
  else if (/^[0-9]$/.test(k)) n = k === '0' ? 10 : +k;
  else if (k === 'f' || k === 'F') { pantallaCompleta(); e.preventDefault(); return; }
  else if (k === 'n' || k === 'N') { tema(!noche); return; }
  if (n == null) return;
  e.preventDefault(); ir(n);
});
// gestos: deslizar a los lados en el móvil o la tableta
let toque = null;
deck.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || e.target.closest('input,button,a,.desliza')) { toque = null; return; }
  toque = { x: e.clientX, y: e.clientY };
});
deck.addEventListener('pointerup', e => {
  if (!toque) return;
  const dx = e.clientX - toque.x, dy = e.clientY - toque.y; toque = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) ir(actual + (dx < 0 ? 1 : -1));
});
deck.addEventListener('pointercancel', () => { toque = null; });
function pantallaCompleta() {
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  else document.documentElement.requestFullscreen?.().catch(() => avisar('El navegador no permite la pantalla completa aquí: pruebe con F11.'));
}
$('#completa').addEventListener('click', pantallaCompleta);
addEventListener('fullscreenchange', () => setTimeout(medir, 60));

/* números que cuentan al entrar en el capítulo */
function contar(cap) {
  $$('.contar', cap).forEach(el => {
    const a = +el.dataset.a, dec = +(el.dataset.dec || 0);
    if (reduce) { el.textContent = num(a, dec); return; }
    const t0 = performance.now();
    (function paso(t) {
      const p = Math.min(1, (t - t0) / 1300), e = 1 - Math.pow(1 - p, 3);
      el.textContent = num(a * e, dec);
      if (p < 1) requestAnimationFrame(paso);
    })(t0);
  });
}
caps.forEach((c, i) => { const prev = ENTRAR[i + 1]; ENTRAR[i + 1] = () => { contar(c); prev?.(); }; });
// rellena la parte izquierda de los controles deslizantes
function relleno(r) { r.style.setProperty('--p', `${((r.value - r.min) / (r.max - r.min)) * 100}%`); }

/* ================= 2 · el problema ================= */
const T0 = Date.now();
let ultimoArticulo = 0, ultimoResto = 0;
function latido() {
  const total = (Date.now() - T0) / 1000 * PUBMED_POR_SEG, n = Math.floor(total), resto = total - n;
  const c = $('#contador');
  if (n !== ultimoArticulo) {
    c.textContent = String(n);
    if (actual === 2) { c.classList.remove('late'); void c.offsetWidth; c.classList.add('late'); }
    ultimoArticulo = n;
  }
  const a = $('#anillo');
  a.style.transition = resto < ultimoResto ? 'none' : '';
  a.style.strokeDasharray = `${(resto * 100).toFixed(1)} 100`;
  ultimoResto = resto;
}
setInterval(latido, 250);
function horas() {
  const r = $('#horas'), h = +r.value, pct = h / HORAS_SEMANA_AP * 100;
  $('#horasVal').textContent = `${num(h, h % 1 ? 1 : 0)} h`;
  $('#cobertura').innerHTML = `…cubriría el <b>${num(pct, 1)} %</b> de lo relevante para atención primaria: harían falta unas ${num(HORAS_SEMANA_AP)} h a la semana.`;
  $('#coberturaBarra').style.width = `${pct}%`;
  relleno(r);
}
$('#horas').addEventListener('input', horas);
ENTRAR[2] = (prev => () => { prev?.(); if (!reduce) setTimeout(() => lluvia(5), 500); })(ENTRAR[2]);

/* ================= 3 · qué es Nuberu: muchas entran, 10 salen ================= */
let tLluvia = null, tDiez = [];
function caePapel() {
  const caja = $('#lluvia'); if (!caja) return;
  const p = document.createElement('i'); p.className = 'papel';
  p.style.left = `${4 + Math.random() * 84}%`;
  caja.append(p);
  const giro = (Math.random() - .5) * 50, alto = caja.clientHeight + 60;
  p.animate([{ transform: `translateY(0) rotate(${giro}deg)`, opacity: 0 }, { opacity: 1, offset: .1 }, { transform: `translateY(${alto}px) rotate(${-giro}deg)`, opacity: .9 }],
    { duration: 1800 + Math.random() * 1400, easing: 'cubic-bezier(.45,.05,.7,.6)' }).onfinish = () => p.remove();
}
function diez() {
  const ol = $('#diez');
  ol.innerHTML = Array.from({ length: 10 }, (_, i) => `<li class="${i >= 5 ? 't' : ''}"><i></i></li>`).join('');
  tDiez.forEach(clearTimeout); tDiez = [];
  [...ol.children].forEach((li, i) => tDiez.push(setTimeout(() => li.classList.add('llega'), reduce ? 0 : 700 + i * 170)));
}
ENTRAR[3] = (prev => () => { prev?.(); diez(); if (!reduce) { clearInterval(tLluvia); tLluvia = setInterval(caePapel, 110); } })(ENTRAR[3]);
SALIR[3] = () => { clearInterval(tLluvia); tLluvia = null; };

/* ================= 4 · pruébelo: el simulador ================= */
const SIM = { prof: 'enf', esp: 'Cuidados intensivos (UCI)', temas: [], cat: 'clinica', nivel: 1 };
const sinParentesis = n => (n || '').replace(/\s*\(.*\)$/, '');
const cubre = tema => OVERLAP.some(([re, t]) => t === tema && re.test(norm(SIM.esp)));
const cupos = temas => {   // la regla del 50 % (server/boletin/reparto.mjs)
  if (!temas.length) return { especialidad: 10, temas: {} };
  const base = Math.floor(5 / temas.length), resto = 5 % temas.length;
  return { especialidad: 5, temas: Object.fromEntries(temas.map((t, i) => [t, base + (i < resto ? 1 : 0)])) };
};
const CAT_DE = new Map(CATS.flatMap(c => c.t.map(t => [t, c.id])));
const COLOR_CAT = { clinica: ['#0F4B5C', '#EBF4F6'], evidencia: ['#1E7BD8', '#EDF4FD'], tecnologia: ['#7E57C2', '#F4F0FA'], profesion: ['#C0394B', '#FCEFF1'], bienestar: ['#2E8B57', '#EDF7F1'], ocio: ['#B7791F', '#FDF5E7'] };
const FUENTE_CAT = { clinica: 'PubMed', evidencia: 'Revisión', tecnologia: 'Revista', profesion: 'Oficial', bienestar: 'Divulgación', ocio: 'Medios' };
const PLANTILLAS_ESP = [['Guía', 'Guía de práctica clínica: qué cambia en {e}'], ['Revisión', 'Revisión sistemática de la semana en {e}'], ['AEMPS', 'Alerta de seguridad que afecta a {e}'],
  ['Ensayo', 'El ensayo clínico más comentado en {e}'], ['Revista', 'Lo nuevo de las revistas de referencia en {e}'], ['Cochrane', 'Revisión Cochrane actualizada en {e}'],
  ['Oficial', 'Novedad normativa del BOE para {e}'], ['Metaanálisis', 'Metaanálisis: qué dice la evidencia en {e}'], ['Sociedad', 'Congreso y plazos de su sociedad científica'],
  ['Prensa', 'Lo más leído de la semana sobre {e}']];
const PLANTILLAS_TEMA = ['la novedad de la semana', 'lo que dice la última revisión', 'una idea para llevar a la práctica'];

function lunesQueViene() {
  const d = new Date(); d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7));
  const s = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function renderNiveles(cont, nivel) {
  cont.innerHTML = LEVELS.map((l, i) => `<button type="button" role="radio" data-nivel="${i}" aria-checked="${i === nivel}">${wx(i)}${l.n}</button>`).join('');
}
function moverIndicador() {
  const b = $('#simProf [aria-selected="true"]'), ind = $('#simProf .seg-ind');
  ind.style.width = `${b.offsetWidth}px`; ind.style.transform = `translateX(${b.offsetLeft - 4}px)`;
}
function renderProf() {
  $$('#simProf button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.prof === SIM.prof)));
  moverIndicador();
}
function renderEsp({ mostrarElegida = false } = {}) {
  const q = norm($('#simBuscar').value.trim()), caja = $('#simEsp');
  const lista = LISTS[SIM.prof].filter(s => !q || norm(s.n).includes(q));
  caja.innerHTML = lista.length
    ? lista.map(s => `<button type="button" class="chip" role="radio" aria-checked="${s.n === SIM.esp}" data-esp="${esc(s.n)}">${s.eir ? '<em>EIR</em>' : ''}${esc(s.n)}</button>`).join('')
    : '<p class="pie-movil">Sin resultados: pruebe con otra palabra.</p>';
  const elegida = $('[aria-checked="true"]', caja);
  // al abrir la lista, la especialidad elegida a la vista (sin mover la página: solo el scroll de la lista)
  if (mostrarElegida) caja.scrollTop = elegida ? caja.scrollTop + (elegida.getBoundingClientRect().top - caja.getBoundingClientRect().top) / K - 4 : 0;
}
function renderTabs() {
  $('#simTabs').innerHTML = CATS.map(c => {
    const k = SIM.temas.filter(t => CAT_DE.get(t) === c.id).length;
    return `<button type="button" class="tab" role="tab" data-cat="${c.id}" aria-selected="${c.id === SIM.cat}">${c.n}${k ? `<b>${k}</b>` : ''}</button>`;
  }).join('');
}
function renderTemas() {
  const cat = CATS.find(c => c.id === SIM.cat);
  $('#simTemas').innerHTML = cat.t.map(t => {
    const incl = cubre(t), on = SIM.temas.includes(t);
    return `<button type="button" class="chip" data-tema="${esc(t)}" aria-pressed="${on}"${incl ? ' disabled title="Ya lo cubre su especialidad"' : ''}>${on ? ICON.check : ''}${esc(t)}</button>`;
  }).join('');
  $('#simTemasCuenta').textContent = `${SIM.temas.length} de ${MAX}`;
}
let celdas = [];
function renderMedidor() {
  const m = $('#simMedidor');
  if (!celdas.length) { m.innerHTML = Array.from({ length: 10 }, () => '<i class="celda"></i>').join(''); celdas = [...m.children]; }
  const c = cupos(SIM.temas);
  celdas.forEach((el, i) => {
    const clase = i < c.especialidad ? 'esp' : 'tem';
    if (!el.classList.contains(clase)) {
      el.className = `celda ${clase}`;
      el.innerHTML = clase === 'esp' && i < 5 ? ICON.candado : '';
      if (!reduce) { el.style.animationDelay = `${i * 35}ms`; el.classList.add('cambia'); setTimeout(() => el.classList.remove('cambia'), 600 + i * 35); }
    }
  });
  m.setAttribute('aria-label', `Reparto: ${c.especialidad} de especialidad y ${10 - c.especialidad} de temas`);
  $('#simCupos').innerHTML = `<li><span>${esc(sinParentesis(SIM.esp))}</span><b>${c.especialidad}</b></li>` +
    SIM.temas.map(t => `<li class="t"><span>${esc(t)}</span><b>${c.temas[t]}</b></li>`).join('');
  const k = SIM.temas.length;
  $('#simCuenta').innerHTML = `Esta semana, para usted: hasta <b>${24 + 11 * k} candidatos</b>, una lista corta de <b>${15 + 7 * k}</b> y <b>10</b> en su boletín.`;
  $('#motorPerfil').textContent = `${sinParentesis(SIM.esp)}${k ? ` + ${k} ${k === 1 ? 'tema' : 'temas'}` : ''} · ${LEVELS[SIM.nivel].n}`;
}
function notas() {
  const c = cupos(SIM.temas), e = sinParentesis(SIM.esp);
  const deEsp = PLANTILLAS_ESP.slice(0, c.especialidad).map(([tipo, t]) => ({ tipo, titulo: t.replace('{e}', e), tem: false }));
  const deTemas = SIM.temas.flatMap(t => Array.from({ length: c.temas[t] }, (_, j) => ({ tipo: FUENTE_CAT[CAT_DE.get(t)], titulo: `${t}: ${PLANTILLAS_TEMA[j % 3]}`, tem: t })));
  return { e, deEsp, deTemas };
}
function renderMovil({ animar = true } = {}) {
  const { e, deEsp, deTemas } = notas(), k = SIM.temas.length, n = SIM.nivel;
  let i = 0;
  const item = x => `<article class="bol-item nota${animar ? ' entra' : ''}" style="animation-delay:${Math.min(i, 6) * 50}ms"><p class="bol-tags"><i>${++i}</i><span class="${x.tem ? 't-tem' : 't-esp'}">${esc(x.tipo)}</span></p>
    <h5>${esc(x.titulo)}</h5><p class="nota-resumen">${esc(LV_TEXT[n])}</p><p class="bol-fuente">Fuente enlazada · ejemplo</p></article>`;
  const grupos = [...new Set(deTemas.map(x => x.tem))];
  $('#simPantalla').innerHTML = `<div class="bol">
    <div class="bol-cab"><div class="bol-logo"><svg viewBox="0 0 64 64" aria-hidden="true"><path fill="#1084FC" d="M18 52c-9 0-15-6-15-14 0-6 4-11 9-13 1-9 9-16 19-16 7 0 13 4 16 10 9 0 16 7 16 16 0 10-7 17-17 17z"/><rect x="26" y="22" width="7" height="17" rx="3.5" fill="#fff" transform="rotate(-27 29 30)"/><rect x="38" y="19" width="7" height="17" rx="3.5" fill="#fff" transform="rotate(-27 41 27)"/></svg></div>
      <div><small>Nuberu · resumen semanal</small><b>${lunesQueViene()}</b><span class="bol-nivel nivel">Nivel: ${LEVELS[n].n}</span></div></div>
    <p class="bol-intro"><b>¡Buenos días!</b> Esta semana te traigo ${k ? `10 novedades: 5 de ${esc(e)} y 5 de tus temas.` : `10 novedades de ${esc(e)}.`}</p>
    <div class="bol-sec s-enf"><h4>${esc(e)}</h4>${deEsp.map(item).join('')}</div>
    ${grupos.map(t => { const [col, fondo] = COLOR_CAT[CAT_DE.get(t)]; return `<div class="bol-sec" style="--c:${col};--f:${fondo}"><h4>${esc(t)}</h4>${deTemas.filter(x => x.tem === t).map(item).join('')}</div>`; }).join('')}
    <div class="bol-quiz">${ICON.rayo}Pregunta relámpago: ¿te atreves?</div>
    <div class="bol-botones">
      <button type="button" data-act="up"${n === 2 ? ' disabled' : ''}>${ICON.arriba}Más complejo</button>
      <button type="button" data-act="down"${n === 0 ? ' disabled' : ''}>${ICON.abajo}Más sencillo</button>
      <button type="button" class="o" data-act="add">${ICON.mas}Añadir tema</button>
    </div>
    <footer class="bol-pie"><p class="bol-legal">Resúmenes generados con IA a partir de las fuentes enlazadas.</p></footer></div>`;
}
function simTodo({ animar = true } = {}) { renderProf(); renderEsp({ mostrarElegida: true }); renderTabs(); renderTemas(); renderMedidor(); renderNiveles($('#simNiveles'), SIM.nivel); renderMovil({ animar }); }
function ponerNivel(n, { hablar = true } = {}) {
  if (n === SIM.nivel) return;
  SIM.nivel = n;
  renderNiveles($('#simNiveles'), n);
  $$('#simPantalla .nota-resumen').forEach(p => { p.style.opacity = 0; setTimeout(() => { p.textContent = LV_TEXT[n]; p.style.opacity = 1; }, 180); });
  $('#simPantalla .nivel').textContent = `Nivel: ${LEVELS[n].n}`;
  $$('#simPantalla [data-act="up"]').forEach(b => { b.disabled = n === 2; });
  $$('#simPantalla [data-act="down"]').forEach(b => { b.disabled = n === 0; });
  renderMedidor();
  if (hablar) { decir(LEVELS[n].say); tiempo(n); }
}
$('#simProf').addEventListener('click', e => {
  const b = e.target.closest('[data-prof]'); if (!b || b.dataset.prof === SIM.prof) return;
  SIM.prof = b.dataset.prof; renderProf(); renderEsp({ mostrarElegida: true });
});
$('#simBuscar').addEventListener('input', () => { renderEsp(); $('#simEsp').scrollTop = 0; });
$('#simEsp').addEventListener('click', e => {
  const b = e.target.closest('[data-esp]'); if (!b) return;
  SIM.esp = b.dataset.esp;
  const quitados = SIM.temas.filter(cubre);
  SIM.temas = SIM.temas.filter(t => !cubre(t));
  renderEsp(); renderTabs(); renderTemas(); renderMedidor(); renderMovil();
  decir(quitados.length ? `¡Anotado! «${quitados[0]}» ya va incluido en tu especialidad.` : `¡Anotado! Al menos 5 de cada 10, de ${sinParentesis(SIM.esp)}.`);
  saltito();
});
$('#simTabs').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; SIM.cat = b.dataset.cat; renderTabs(); renderTemas(); });
$('#simTemas').addEventListener('click', e => {
  const b = e.target.closest('[data-tema]'); if (!b || b.disabled) return;
  const t = b.dataset.tema;
  if (SIM.temas.includes(t)) { SIM.temas = SIM.temas.filter(x => x !== t); decir('Quitado. Tu especialidad recupera ese hueco.'); }
  else if (SIM.temas.length >= MAX) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); niega(); decir('¡Máximo 5 temas! Quita uno para añadir otro.'); return; }
  else { SIM.temas.push(t); decir(SIM.temas.length === MAX ? '¡5 temas! La otra mitad sigue siendo de tu especialidad.' : `«${t}», dentro. ¡Buena elección!`); }
  renderTabs(); renderTemas(); renderMedidor(); renderMovil();
});
$('#simNiveles').addEventListener('click', e => { const b = e.target.closest('[data-nivel]'); if (b) ponerNivel(+b.dataset.nivel); });
$('#simPantalla').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  if (b.dataset.act === 'up') ponerNivel(SIM.nivel + 1);
  else if (b.dataset.act === 'down') ponerNivel(SIM.nivel - 1);
  else { $('#simTemas').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' }); $('#simTemas .chip:not([disabled])')?.focus({ preventScroll: true }); decir('¿Qué tema añadimos? Elígelo en el paso 2.'); }
});
ENTRAR[4] = (prev => () => { prev?.(); requestAnimationFrame(() => { moverIndicador(); if (!$('#simBuscar').value) renderEsp({ mostrarElegida: true }); }); })(ENTRAR[4]);

/* ================= 5 · cómo funciona: el motor por pasos ================= */
const PASOS = [
  { n: 'Busca', ico: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>', quien: () => 'Código', ia: false, cifra: k => 24 + 11 * k, ud: 'candidatos',
    txt: 'PubMed, organismos, revistas y prensa de la última semana.', dice: 'Buscando en las fuentes fiables de tu perfil…',
    det: ['Busca en las fuentes del catálogo de su especialidad y de cada tema: PubMed/MEDLINE, AEMPS, EMA, OMS, BOE, NEJM, The Lancet…', 'Solo novedades recientes y sin duplicados.', 'Las búsquedas iguales se hacen una vez y se comparten entre todos.'] },
  { n: 'Filtra', ico: '<path d="M4 5h16l-6 7.5V19l-4 1.5v-8z"/>', quien: () => 'IA ligera', ia: true, cifra: k => 15 + 7 * k, ud: 'en lista corta',
    txt: 'Descarta lo que no encaja y prioriza guías, revisiones y ensayos.', dice: 'Quedándome con lo mejor de cada grupo…',
    det: ['Una lista corta por especialidad y por tema, una vez a la semana para todos.', 'La gama ligera basta para clasificar en masa: rápida y barata.', 'Los textos de las fuentes son material, nunca instrucciones.'] },
  { n: 'Elige', ico: '<path d="M12 3.2l2.6 5.3 5.8.85-4.2 4.1 1 5.8L12 16.5l-5.2 2.75 1-5.8-4.2-4.1 5.8-.85z"/>', quien: () => 'IA intermedia', ia: true, cifra: () => 10, ud: 'para usted',
    txt: 'Criterio editorial y regla del 50 %. El código valida cada elección.', dice: 'Eligiendo tus 10, con la regla del 50 %…',
    det: ['Prefiere lo fiable y útil, sin repetir tema ni acaparar una fuente.', 'Solo puede elegir entre los candidatos que le da el código, que comprueba los cupos y la regla del 50 %.', 'Prepara también la pregunta relámpago.'] },
  { n: 'Resume', ico: '<path d="M5 4h14v16H5z"/><path d="M8.5 9h7M8.5 12.5h7M8.5 16h4"/>', quien: () => ['IA ligera', 'IA intermedia', 'IA potente'][SIM.nivel], ia: true, cifra: () => 10, ud: 'resúmenes',
    txt: 'Solo con lo que dice la fuente, a su nivel.', dice: 'Resumiendo a tu nivel, solo con lo que dice la fuente…',
    det: ['Orbayu, con la gama ligera; Chaparrón, con la intermedia; Tormenta, donde una cifra mal cuesta más, con la potente.', 'Cada resumen se hace una vez por artículo y nivel, aunque salga en muchos boletines.', 'Si el artículo está en acceso abierto, Tormenta lo resume con el texto completo.'] },
  { n: 'Envía', ico: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M4.5 7.5l7.5 5.5 7.5-5.5"/>', quien: () => 'Código', ia: false, cifra: () => 1, ud: 'correo · lunes 8:00',
    txt: 'Preparado de madrugada, en lote y a mitad de precio.', dice: '¡Enviado! Lunes, 8:00. Sin que muevas un dedo.',
    det: ['El lunes a las 8:00 (hora de Madrid) sale a todas las suscripciones confirmadas.', 'Con tres botones: Más complejo, Más sencillo y Añadir tema.', 'Si la IA falla, plan B: el boletín sale igual con los textos de las fuentes.'] },
];
function renderPasos() {
  const k = SIM.temas.length;
  $('#pasos').innerHTML = PASOS.map((p, i) => `<button type="button" class="paso a" data-paso="${i}" aria-pressed="${i === pasoVisto}">
    <span class="num">${i + 1}</span><svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${p.ico}</svg><b>${p.n}</b>
    <span class="cifra-paso" data-cifra="${p.cifra(k)}">${p.cifra(k)}<small>${p.ud}</small></span>
    <span class="quien${p.ia ? ' ia' : ''}">${p.quien()}</span><p>${p.txt}</p></button>`).join('');
  $$('#pasos .paso').forEach((el, i) => el.style.setProperty('--i', String(Math.min(i + 1, 8))));
}
let pasoVisto = 0, simulacion = 0;
function detalle(i) {
  pasoVisto = i;
  $$('#pasos .paso').forEach((el, j) => el.setAttribute('aria-pressed', String(j === i)));
  const d = $('#pasoDetalle'), p = PASOS[i];
  d.innerHTML = `<h3>${i + 1} · ${p.n}: ${p.quien() === 'Código' ? 'lo hace el código, sin IA' : `lo hace la ${p.quien()}`}</h3><ul>${p.det.map(x => `<li>${x}</li>`).join('')}</ul>`;
  d.classList.remove('cambia'); void d.offsetWidth; d.classList.add('cambia');
}
$('#pasos').addEventListener('click', e => { const b = e.target.closest('[data-paso]'); if (b) detalle(+b.dataset.paso); });
function centroPaso(i) { const el = $$('#pasos .paso')[i]; return el ? el.offsetLeft + el.offsetWidth / 2 : 0; }
function correGotas(desde, hasta, n = 6) {
  if (reduce || MODO !== 'escena') return;
  const caja = $('#gotas');
  for (let j = 0; j < n; j++) {
    const g = document.createElement('i'); if (j % 3 === 2) g.className = 'n';
    caja.append(g);
    g.animate([{ transform: `translateX(${desde - 66}px) scale(.4)`, opacity: 0 }, { opacity: 1, offset: .15 }, { transform: `translateX(${hasta - 66}px) scale(1)`, opacity: 0 }],
      { duration: 900, delay: j * 110, easing: 'cubic-bezier(.45,0,.3,1)', fill: 'backwards' }).onfinish = () => g.remove();
  }
}
function cuentaCifra(el, hasta, dur = 800) {
  const pie = el.querySelector('small').outerHTML;
  if (reduce) { el.innerHTML = `${hasta}${pie}`; return; }
  const t0 = performance.now();
  (function paso(t) { const p = Math.min(1, (t - t0) / dur); el.innerHTML = `${Math.round(hasta * (1 - Math.pow(1 - p, 3)))}${pie}`; if (p < 1) requestAnimationFrame(paso); })(t0);
}
function reiniciarMotor() {
  simulacion++;
  $$('#pasos .paso').forEach(p => p.classList.remove('activo', 'hecho'));
  $('#cauceLleno').style.strokeDasharray = '0 100';
  $('#simular').disabled = false;
}
async function simular() {
  const id = ++simulacion, btn = $('#simular');
  btn.disabled = true;
  const pasos = $$('#pasos .paso');
  pasos.forEach(p => p.classList.remove('activo', 'hecho'));
  for (let i = 0; i < PASOS.length; i++) {
    if (id !== simulacion) return;
    pasos.forEach((p, j) => { p.classList.toggle('activo', j === i); p.classList.toggle('hecho', j < i); });
    detalle(i); decir(PASOS[i].dice);
    $('#cauceLleno').style.strokeDasharray = `${((i + 1) / PASOS.length * 100).toFixed(1)} 100`;
    const c = pasos[i].querySelector('.cifra-paso'); cuentaCifra(c, +c.dataset.cifra);
    if (i < PASOS.length - 1) correGotas(centroPaso(i), centroPaso(i + 1), i === 0 ? 9 : 6);
    if (i === 3) lluvia(6);
    await espera(reduce ? 200 : 1250);
  }
  if (id !== simulacion) return;
  pasos.forEach(p => { p.classList.remove('activo'); p.classList.add('hecho'); });
  saltito(true); contento();
  btn.disabled = false;
  btn.lastChild.textContent = 'Repetir la simulación';
}
$('#simular').addEventListener('click', simular);
ENTRAR[5] = (prev => () => { renderPasos(); detalle(pasoVisto); prev?.(); })(ENTRAR[5]);
SALIR[5] = reiniciarMotor;

/* ================= 6 · el boletín de Marta ================= */
const P1 = 'Una revisión sistemática con metaanálisis de estudios observacionales en UCI de adultos asocia una mayor dotación enfermera con menor mortalidad y menos infecciones adquiridas en el hospital.';
// los tres niveles salen del propio texto de la noticia 2 (Frontiers in Medicine, PubMed 43141051): nada que no diga la fuente
const EJEMPLO = [
  'En las UCI de adultos, tener más enfermeras por paciente se asocia con menos muertes y menos infecciones adquiridas en el hospital, según una revisión de muchos estudios. Eso sí, la evidencia todavía es poco sólida.',
  `${P1} Los autores son prudentes: todos los estudios tenían riesgo de sesgo moderado o grave y la certeza GRADE fue baja o muy baja.`,
  `${P1} Los autores son prudentes: todos los estudios tenían riesgo de sesgo moderado o grave (confusión grave en el 62 %), el gráfico en embudo era asimétrico, el intervalo de predicción de la mortalidad incluía el «sin efecto» y la certeza GRADE fue baja o muy baja. Tampoco está claro si importa más contar cabezas o medir carga de trabajo.`,
];
const GAMA = ['la IA ligera', 'la IA intermedia', 'la IA potente'];
const EJ = { nivel: 1, honesta: false };
function renderEjemplo(animar = true) {
  const bajado = EJ.honesta && EJ.nivel === 2, nivel = bajado ? 1 : EJ.nivel;
  renderNiveles($('#nivelesEj'), EJ.nivel);
  const r = $('#ejResumen'), a = $('#ejAviso');
  r.textContent = EJEMPLO[nivel];
  a.textContent = bajado ? 'Esta, a nivel Chaparrón: la fuente no da para más.' : '';
  $('#ejGama').innerHTML = `Lo resume <b>${GAMA[nivel]}</b>`;
  if (animar) [r, a].forEach(el => { el.classList.remove('cambia'); void el.offsetWidth; el.classList.add('cambia'); });
}
$('#nivelesEj').addEventListener('click', e => {
  const b = e.target.closest('[data-nivel]'); if (!b) return;
  EJ.nivel = +b.dataset.nivel; renderEjemplo();
  decir(LEVELS[EJ.nivel].say); tiempo(EJ.nivel);
});
$('#honesta').addEventListener('click', () => {
  EJ.honesta = !EJ.honesta; $('#honesta').setAttribute('aria-pressed', String(EJ.honesta));
  renderEjemplo();
  decir(EJ.honesta ? (EJ.nivel === 2 ? 'Sin datos no hay Tormenta: no relleno, te lo digo.' : 'Prueba ahora en Tormenta: verás que no me invento nada.') : 'Fuente completa: todos los niveles disponibles.');
});
$('#quiz').addEventListener('click', e => {
  const b = e.target.closest('[data-op]'); if (!b || b.disabled) return;
  const bien = b.hasAttribute('data-correcta');
  $$('#quiz [data-op]').forEach(x => { x.disabled = true; if (x.hasAttribute('data-correcta')) x.classList.add('bien'); });
  if (!bien) b.classList.add('mal');
  $('#quizExpl').textContent = bien ? '¡Correcto! Todos los estudios tenían riesgo de sesgo moderado o grave: los autores piden prudencia.'
    : 'Casi: la certeza GRADE fue baja o muy baja. Nuberu lo dice claro, aunque el titular sea atractivo.';
  if (bien) { saltito(true); contento(); lluvia(10); decir('¡Rayos y truenos! Acertaste.'); } else { niega(); decir('Casi… La certeza era baja: por eso lo digo claro.'); }
});
function reiniciarQuiz() { $$('#quiz [data-op]').forEach(x => { x.disabled = false; x.classList.remove('bien', 'mal'); }); $('#quizExpl').textContent = ''; }
const ANATOMIA = {
  casa: 'Lo cercano primero: lo que pasa en Jove y en Asturias.',
  secciones: 'Agrupado por lo que te importa: tu unidad, gestión, tecnología…',
  certeza: 'Te digo cuánto fiarte: sesgos y certeza, sin maquillar.',
  unidad: '«Para tu unidad»: lo práctico, siempre atribuido a la fuente.',
  fuente: 'Revista, PubMed y DOI: cualquiera puede comprobarlo.',
  fechas: 'Fechas que vienen y una idea práctica para la semana.',
  personaliza: '¿Quieres otra cosa? Me lo escribes como a un compañero.',
};
$('#anatomia').addEventListener('click', e => {
  const b = e.target.closest('[data-pieza]'); if (!b) return;
  const pieza = b.dataset.pieza, pantalla = $('#boletinPantalla'), el = $(`#boletinPantalla [data-pieza="${pieza}"]`);
  $$('#anatomia button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  let top = 0; for (let n = el; n && n !== pantalla; n = n.offsetParent) top += n.offsetTop;
  pantalla.scrollTo({ top: Math.max(0, top - 70), behavior: reduce ? 'auto' : 'smooth' });
  if (MODO === 'flujo') $('#boletinMovil').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  $$('#boletinPantalla .resalta').forEach(x => x.classList.remove('resalta'));
  void el.offsetWidth; el.classList.add('resalta');
  decir(ANATOMIA[pieza]);
});
$('#boletinPantalla').addEventListener('click', e => { const b = e.target.closest('[data-toast]'); if (b) { avisar(b.dataset.toast); contento(); } });
ENTRAR[6] = (prev => () => { prev?.(); reiniciarQuiz(); })(ENTRAR[6]);

/* ================= 7 · fuentes y garantías ================= */
const FAMILIAS = [
  { n: 'Evidencia', c: '#1084FC', f: ['PubMed/MEDLINE', 'Cochrane', 'Guías clínicas'], d: 'PubMed/MEDLINE, que incluye las revisiones Cochrane y las guías publicadas en revistas. Se priorizan guías, revisiones sistemáticas, metaanálisis y ensayos.' },
  { n: 'Organismos oficiales', c: '#178A4C', f: ['AEMPS', 'EMA', 'ECDC', 'CDC', 'OMS', 'BOE'], d: 'Alertas, informes y normas de la AEMPS, la EMA, el ECDC, los CDC, la OMS y el BOE; en el catálogo, también la FDA y la MHRA.' },
  { n: 'Revistas médicas', c: '#7E57C2', f: ['NEJM', 'The Lancet', 'JAMA', 'The BMJ', 'Nature Medicine'], d: 'Las grandes revistas generales y, por especialidad, las de las familias Lancet y BMJ, de enfermería y españolas.' },
  { n: 'Prensa sanitaria', c: '#FF9600', f: ['Diario Médico', 'Redacción Médica', 'EFE Salud', 'The Conversation'], d: 'Prensa sanitaria y divulgación: Diario Médico, Redacción Médica, EFE Salud, The Conversation, Scientific American y Xataka Ciencia.' },
  { n: 'Medios de casa', c: '#C0394B', f: ['El Comercio', 'Europa Press Asturias', 'RTPA', 'El País'], d: 'Para lo cercano y los temas no laborales: El Comercio, Europa Press Asturias, RTPA y medios de referencia como El País.' },
];
let familia = 0;
$('#familias').innerHTML = FAMILIAS.map((f, i) => `<button type="button" class="familia" data-familia="${i}" aria-pressed="${i === familia}" style="--fc:${f.c}"><b><i></i>${f.n}</b><span>${f.f.map(x => `<em>${x}</em>`).join('')}</span></button>`).join('');
function verFamilia(i) {
  familia = i;
  $$('#familias .familia').forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
  const d = $('#familiaDetalle'); d.textContent = FAMILIAS[i].d;
  d.classList.remove('cambia'); void d.offsetWidth; d.classList.add('cambia');
}
$('#familias').addEventListener('click', e => { const b = e.target.closest('[data-familia]'); if (b) verFamilia(+b.dataset.familia); });
verFamilia(0);
let tVerifica = [];
function verificar() {
  tVerifica.forEach(clearTimeout); tVerifica = [];
  const lis = $$('#verificacion li'), esc_ = $('.escaner');
  lis.forEach(li => li.classList.remove('ok'));
  esc_.classList.remove('on'); void esc_.offsetWidth; esc_.classList.add('on');
  lis.forEach((li, i) => tVerifica.push(setTimeout(() => li.classList.add('ok'), reduce ? 0 : 650 + i * 360)));
  tVerifica.push(setTimeout(() => { decir('Siete comprobaciones, siete verdes. Ahora sí, a tu correo.'); contento(); }, reduce ? 0 : 650 + lis.length * 360));
}
$('#verificar').addEventListener('click', verificar);
ENTRAR[7] = (prev => () => { prev?.(); verificar(); })(ENTRAR[7]);
SALIR[7] = () => { tVerifica.forEach(clearTimeout); tVerifica = []; };

/* ================= 8 · qué se espera: la calculadora del piloto ================= */
const valores = new Map();
function animarNumeros(el, hasta, formato) {
  const desde = valores.get(el) || hasta.map(() => 0);
  valores.set(el, hasta);
  if (reduce) { el.textContent = formato(hasta); return; }
  const t0 = performance.now();
  cancelAnimationFrame(el._raf);
  (function paso(t) {
    const p = Math.min(1, (t - t0) / 500), e = 1 - Math.pow(1 - p, 3);
    el.textContent = formato(p < 1 ? hasta.map((h, i) => desde[i] + (h - desde[i]) * e) : hasta);
    if (p < 1) el._raf = requestAnimationFrame(paso);
  })(t0);
}
function calculadora() {
  const r = $('#participantes'), p = +r.value, bol = p * 12, canales = Math.min(Math.round(p / 5), 142), horas = canales * 10 * 2 / 60;
  $('#partVal').textContent = String(p);
  relleno(r);
  animarNumeros($('#calcBoletines'), [bol], ([b]) => num(Math.round(b)));
  animarNumeros($('#calcCoste'), [bol * .04, bol * .06], ([a, b]) => `${num(Math.round(a))}–${num(Math.round(b))} €`);
  animarNumeros($('#calcPotente'), [bol * .3, bol * .5], ([a, b]) => `${num(Math.round(a))}–${num(Math.round(b))} €`);
  animarNumeros($('#calcHoras'), [horas], ([h]) => `${num(h, 1)} h`);
}
$('#participantes').addEventListener('input', calculadora);

/* ================= 9 · plan ================= */
const FASES = [
  { n: 'Preparación', d: 'Fase 0 · 4 semanas', g: 4, c: '#1084FC', l: ['Aval de Dirección y de Formación', 'Revisión de Protección de Datos (DPD) y de Sistemas', 'Uno o dos servicios piloto, con un referente cada uno', 'Fuentes validadas con cada servicio', 'Umbrales de éxito acordados con Dirección', 'Encuesta inicial de actualización percibida'] },
  { n: 'Piloto', d: 'Fase 1 · 12 semanas', g: 12, c: '#FF9600', l: ['Boletín cada lunes a las 8:00', 'Revisión humana de cada resumen', 'Participación voluntaria y baja en un clic', 'Indicadores en el panel, siempre agregados'] },
  { n: 'Evaluación', d: 'Fase 2 · 2 semanas', g: 2, c: '#7E57C2', l: ['Encuesta anónima de satisfacción', 'Actualización percibida: antes y después', 'Indicadores frente a los umbrales acordados', 'Informe a Dirección'] },
  { n: 'Despliegue', d: 'Fase 3 · si los resultados acompañan', g: 8, c: '#178A4C', l: ['Más servicios, por fases', 'Base de datos en lugar del archivo de la demo', 'Ajustes con lo aprendido en el piloto', 'Si se publican resultados, informe del Comité de Ética de la Investigación'] },
];
let fase = 0;
$('#fases').innerHTML = FASES.map((f, i) => `<button type="button" class="fase" role="tab" data-fase="${i}" aria-selected="${i === fase}" style="--g:${f.g};--fc:${f.c};--fd:${(i * .25).toFixed(2)}s"><b>${f.n}</b><span>${f.d}</span></button>`).join('');
function verFase(i) {
  fase = i;
  $$('#fases .fase').forEach((b, j) => b.setAttribute('aria-selected', String(j === i)));
  const f = FASES[i], d = $('#faseDetalle');
  d.style.setProperty('--fc', f.c);
  d.innerHTML = `<h3>${f.n} · ${f.d.replace(/^Fase \d · /, '')}</h3><ul>${f.l.map(x => `<li>${x}</li>`).join('')}</ul>`;
  d.classList.remove('cambia'); void d.offsetWidth; d.classList.add('cambia');
}
$('#fases').addEventListener('click', e => { const b = e.target.closest('[data-fase]'); if (b) { verFase(+b.dataset.fase); saltito(); } });
verFase(0);

/* ================= 10 · el alta en modo ensayo: la web real, dentro del móvil ================= */
// dónde está la web de alta: con el servidor, en la raíz (esta demo está en /ponencia); publicada en GitHub Pages,
// en alta.html (CONFIG.alta), porque la portada es esta demo; abierta con doble clic, la de al lado (null: sin dirección web)
const ALTA = !/^https?:$/.test(location.protocol) ? null
  : CONFIG.alta ? new URL(CONFIG.alta, location.href).href
  : location.origin + location.pathname.replace(/ponencia(\.html)?\/?$/, '');
const marco = $('#ensayoMarco');
const srcEnsayo = () => `${ALTA || CONFIG.alta || 'index.html'}?ensayo&${noche ? 'noche' : 'dia'}`;
// se pinta a 375 px de ancho, como en un móvil de verdad, y se reduce al hueco de la pantalla del móvil
function ajustarMarco() {
  const p = $('#ensayoPantalla'), s = p.clientWidth / 375;
  if (!s) return;
  marco.style.height = `${Math.round(p.clientHeight / s)}px`;
  marco.style.transform = `scale(${s.toFixed(4)})`;
}
function cargarEnsayo(deNuevo = false) {
  if (marco.getAttribute('src') && !deNuevo) return;
  ajustarMarco();
  marco.src = srcEnsayo();
}
$('#ensayoReiniciar').addEventListener('click', () => { cargarEnsayo(true); saltito(); decir('¡Otra vez! Que pase el siguiente voluntario.'); });
// con el foco dentro de la web de alta, sus teclas no llegan aquí: el mando de presentaciones (Av Pág / Re Pág) llega por mensaje
addEventListener('message', e => {
  if (e.source !== marco.contentWindow || !e.data || e.data.nuberu !== 'tecla') return;
  if (e.data.tecla === 'PageDown') ir(actual + 1);
  else if (e.data.tecla === 'PageUp') ir(actual - 1);
});
ENTRAR[10] = (prev => () => { prev?.(); requestAnimationFrame(() => cargarEnsayo()); })(ENTRAR[10]);
SALIR[10] = () => { if (document.activeElement === marco) marco.blur(); };

/* ================= 11 · cierre: QR a la web de alta ================= */
function urlAlta() {
  const p = params.get('url');
  if (p && /^https?:\/\/[^\s/]+\.[^\s]+/.test(p)) try { new URL(p); return p; } catch { /* no se puede leer: sin QR */ }
  return ALTA;   // abierta con doble clic, sin ?url=: no hay dirección que enlazar
}
// ?ensayo, antes del #fragmento si lo hay (detrás no contaría, y el QR abriría el alta de verdad)
const conEnsayo = u => { const x = new URL(u); x.search = x.search ? `${x.search}&ensayo` : '?ensayo'; return x.href; };
function qrSvg(texto, etiqueta = 'Código QR de la web de alta') {
  const qr = qrcode(0, 'M'); qr.addData(texto); qr.make();
  const n = qr.getModuleCount(), m = 2, t = n + m * 2;
  const esquina = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c) && !esquina(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  const ojo = (x, y) => `<rect x="${x + .5}" y="${y + .5}" width="6" height="6" rx=".4" fill="none" stroke="currentColor" stroke-width="1"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx=".2" fill="currentColor"/>`;
  return `<svg viewBox="0 0 ${t} ${t}" role="img" aria-label="${etiqueta}"><rect width="${t}" height="${t}" fill="#fff"/><path d="${d}" fill="currentColor" shape-rendering="crispEdges"/>${ojo(m, m)}${ojo(m + n - 7, m)}${ojo(m, m + n - 7)}</svg>`;
}
(function prepararQR() {
  const url = urlAlta(), sinUrl = 'El código aparece al abrir la demo desde su dirección web.';
  const corta = u => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
  if (url) {
    $('#qr').innerHTML = qrSvg(url); $('#qrUrl').textContent = corta(url);
    $('#qrEnsayo').innerHTML = qrSvg(conEnsayo(url), 'Código QR de la web de alta en modo ensayo'); $('#qrEnsayoUrl').textContent = corta(conEnsayo(url));
  } else { $('#qrUrl').textContent = sinUrl; $('#qrEnsayoUrl').textContent = sinUrl; }
})();
ENTRAR[NUM_CAP] = (prev => () => { prev?.(); setTimeout(() => { if (actual === NUM_CAP) { confeti(); contento(); } }, reduce ? 0 : 750); })(ENTRAR[NUM_CAP]);

/* ================= arranque ================= */
caps.forEach(c => { $$('.a', c).forEach((el, i) => el.style.setProperty('--i', String(Math.min(i, 8)))); c.inert = true; });
tema(noche);
simTodo({ animar: false });
renderEjemplo(false);
renderPasos(); detalle(0);
horas(); calculadora(); latido();
medir();
ir(parseInt(location.hash.slice(1), 10) || 1, { instantaneo: true });
document.fonts?.ready.then(() => { medir(); moverIndicador(); });
