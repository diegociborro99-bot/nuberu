/* Nuberu · lógica de la interfaz de alta (una sola pantalla, sin scroll).
   El build la envuelve en una IIFE en modo estricto junto con datos.js y define CONFIG
   a partir de nuberu.config.json. */
const DOMAINS = CONFIG.dominios;
// ?ensayo: la misma alta, de principio a fin, pero sin servidor: no se guarda nada ni se envía ningún correo
// (la ponencia la enseña dentro de un móvil para que el público la pruebe)
const ENSAYO = new URLSearchParams(location.search).has('ensayo');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(pointer: fine)').matches;
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const ICON = {
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 2.5L5.5 13.5h5.6l-1.1 8 8.5-11.6h-5.8z"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
  // iconos propios en lugar de emojis y flechas de texto (mismo dibujo que los PNG del correo)
  star: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l2.6 5.3 5.8.85-4.2 4.1 1 5.8L12 16.5l-5.2 2.75 1-5.8-4.2-4.1 5.8-.85z"/></svg>',
  thumbUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="10.5" width="4" height="9.5" rx="1.2"/><path d="M7 11.5l3.6-6.9c.55-1.05 2-1.25 2.75-.35.4.5.55 1.15.4 1.8L13 9.5h5.3c1.35 0 2.35 1.25 2.05 2.55l-1.3 6.15c-.2 1.05-1.1 1.8-2.15 1.8H7"/></svg>',
  thumbDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g transform="rotate(180 12 12)"><rect x="3" y="10.5" width="4" height="9.5" rx="1.2"/><path d="M7 11.5l3.6-6.9c.55-1.05 2-1.25 2.75-.35.4.5.55 1.15.4 1.8L13 9.5h5.3c1.35 0 2.35 1.25 2.05 2.55l-1.3 6.15c-.2 1.05-1.1 1.8-2.15 1.8H7"/></g></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  restart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4.2h4.2"/></svg>',
};
const CAT_ICON = {
  clinica: '<path d="M6 4v5a5 5 0 0 0 10 0V4"/><path d="M11 14v1.5a4.5 4.5 0 0 0 9 0V13"/><circle cx="20" cy="11" r="2"/>',
  evidencia: '<path d="M4 5.5h5.5A2.5 2.5 0 0 1 12 8v11a2 2 0 0 0-2-2H4z"/><path d="M20 5.5h-5.5A2.5 2.5 0 0 0 12 8v11a2 2 0 0 1 2-2h6z"/>',
  tecnologia: '<rect x="6" y="6" width="12" height="12" rx="3"/><path d="M10 2.5v3M14 2.5v3M10 18.5v3M14 18.5v3M2.5 10h3M2.5 14h3M18.5 10h3M18.5 14h3"/>',
  profesion: '<rect x="3" y="7.5" width="18" height="12.5" rx="2.5"/><path d="M8.5 7.5V6a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 15.5 6v1.5M3 12.5h18"/>',
  bienestar: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/>',
  ocio: '<path d="M9 18V6.5l10-2V16"/><circle cx="6.8" cy="18" r="2.3"/><circle cx="16.8" cy="16" r="2.3"/>',
};
const catSvg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${CAT_ICON[k]}</svg>`;
// icono de tiempo: 0 orbayu, 1 chaparrón, 2 tormenta
function wx(level) {
  const base = '<path d="M14 30h22a9 9 0 0 0 1.2-17.9A12 12 0 0 0 14.3 8.6 10.6 10.6 0 0 0 14 30z" fill="var(--surf)" stroke="#1084FC" stroke-width="3" stroke-linejoin="round"/>';
  let extra = '';
  if (level === 0) extra = [[17, 37, 'd'], [25, 40, 'd d2'], [33, 37, 'd d3'], [21, 44, 'd d3'], [29, 46, 'd d2']].map(([x, y, c]) => `<circle class="${c}" cx="${x}" cy="${y}" r="1.9" fill="#1084FC"/>`).join('');
  else if (level === 1) extra = [[18, 'd'], [26, 'd d2'], [34, 'd d3']].map(([x, c]) => `<path class="${c}" d="M${x} 35l-3 9" stroke="#1084FC" stroke-width="3" stroke-linecap="round"/>`).join('') +
    [[22, 'd d3'], [30, 'd']].map(([x, c]) => `<path class="${c}" d="M${x} 41l-2 6" stroke="#1084FC" stroke-width="3" stroke-linecap="round"/>`).join('');
  else extra = '<path class="fl" d="M27 32l-7 10h6l-3 9 10-13h-6l3-6z" fill="#FF9600"/>' + [[16, 'd'], [38, 'd d2']].map(([x, c]) => `<path class="${c}" d="M${x} 35l-3 8" stroke="#1084FC" stroke-width="3" stroke-linecap="round"/>`).join('');
  return `<svg class="wx" viewBox="0 0 50 52" aria-hidden="true">${base}${extra}</svg>`;
}
const MINI_CLOUD = '<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="#1084FC" d="M18 52c-9 0-15-6-15-14 0-6 4-11 9-13 1-9 9-16 19-16 7 0 13 4 16 10 9 0 16 7 16 16 0 10-7 17-17 17z"/><rect x="26" y="22" width="7" height="17" rx="3.5" fill="#fff" transform="rotate(-27 29 30)"/><rect x="38" y="19" width="7" height="17" rx="3.5" fill="#fff" transform="rotate(-27 41 27)"/></svg>';

/* ---------------- estado ---------------- */
const S = {
  step: 'email', email: '', consent: false, prof: 'med', q: '', spec: null, topics: [], cat: 'clinica', level: 1,
  subscribed: true, edit: null, snap: null, night: false, reason: null,
  page: { spec: 0, topic: 0 }, pages: { spec: [], topic: [] },
  token: null, boletin: null, generando: null, inicio: 0, confirmada: true, estrellas: 0,   // modo conectado (servidor.js)
};
const app = $('#app'), mascot = $('#mascot'), bubble = $('#bubble'), bubbleText = $('#bubbleText');
const unscroll = el => el.addEventListener('scroll', () => { if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0; } }, { passive: true });
[app, ...document.querySelectorAll('.panel,.gridvp')].forEach(unscroll);
const P = Object.fromEntries($$('.panel').map(p => [p.dataset.step, p]));
const KIND = { email: 'hero', code: 'hero', bye: 'hero', spec: 'compact', topics: 'compact', level: 'compact', prefs: 'compact', done: 'done' };
// nombre para frases («novedades de Enfermería Pediátrica») y nombre corto para etiquetas («Enf. Pediátrica», «Matrona»)
const nice = n => (n || '').replace(/\s*\(.*\)$/, '');
const short = n => nice(n).replace(/^Enfermería Obstétrico-Ginecológica$/, 'Matrona').replace(/^Enfermería (de |del )?/, 'Enf. $1');
const overlaps = topic => S.spec && OVERLAP.some(([re, t]) => t === topic && re.test(norm(S.spec)));
// solo tras un primer toque: antes, Chrome bloquea la vibración y lo anota como error (p. ej. al entrar desde un enlace del correo)
const buzz = p => { try { if (!reduce && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); } catch (e) {} };

/* ---------------- tamaño útil: teclado y zonas seguras ---------------- */
let SAFE = { t: 0, b: 0, l: 0, r: 0 };
function measureSafe() {
  const cs = getComputedStyle($('#safe'));
  SAFE = { t: parseFloat(cs.paddingTop) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0, r: parseFloat(cs.paddingRight) || 0 };
}
function vpSize() { const v = window.visualViewport; return { W: v ? v.width : innerWidth, H: v ? v.height : innerHeight }; }
function applyVV() {
  const v = window.visualViewport; if (!v) return;
  app.style.setProperty('--vvh', v.height + 'px');
  app.style.setProperty('--vvt', v.offsetTop + 'px');
}

/* ---------------- maquetación sin scroll ---------------- */
const RATIO = 445 / 515, FOOT = 26, DONE_MAX = 1180;
const fit = {};
function natural(step) {
  const p = P[step];
  if (KIND[step] === 'hero') { p.classList.add('measure'); p.style.setProperty('--ph', 'auto'); const h = p.offsetHeight; p.classList.remove('measure'); return h; }
  return fit[step] ? fit[step].natural : null;
}
function panelWidth(W, H, side, kind) {
  const L = SAFE.l + 12, R = SAFE.r + 12, avW = W - L - R;
  if (side) { const colW = Math.min(avW * 0.34, 320); const pl = L + colW + 14; return { pl, pw: W - R - pl }; }
  if (kind === 'done' && W >= 900) { const pw = Math.min(avW, DONE_MAX); return { pl: (W - pw) / 2, pw }; }
  const pw = Math.min(W < 560 ? avW : (kind === 'hero' ? 640 : kind === 'done' ? 760 : 780), avW);
  return { pl: (W - pw) / 2, pw };
}
function geometry() {
  const { W, H } = vpSize();
  const T = SAFE.t + 10, B = SAFE.b + FOOT + 4, L = SAFE.l + 12, R = SAFE.r + 12;
  const side = W > H * 1.2 && H < 560;
  const kind = KIND[S.step];
  const g = { W, H, T, B, L, R, side, kind, mode: kind };
  const avW = W - L - R, availH = H - T - B;
  const pw0 = panelWidth(W, H, side, kind);
  P[S.step].style.setProperty('--pw', pw0.pw + 'px');
  if (S.step === 'prefs') { P.prefs.classList.toggle('narrowp', pw0.pw < 520); $('#prefs').classList.toggle('two', pw0.pw >= (side ? 380 : 480) && H < 560); }
  if (S.step === 'level') $('#levels').className = 'levels ' + (pw0.pw >= 600 || side ? 'row' : 'col');
  const nat = natural(S.step);
  if (side) {
    const colW = Math.min(avW * 0.34, 320);
    g.colW = colW; g.pl = L + colW + 14; g.pw = W - R - g.pl;
    const mhMax = kind === 'hero' ? H * 0.46 : H * 0.34;
    g.mw = Math.min(colW * 0.84, mhMax / RATIO); g.mh = g.mw * RATIO; g.mx = L + (colW - g.mw) / 2;
    g.bmode = 'tt'; g.bw = colW - 6;
    const bh = bubbleHeight(g.bw, true);
    const colH = H - B - 46 - 10 - T;            // hueco libre sobre el botón día/noche
    let groupH = g.mh + 16 + bh;
    if (groupH > colH) { g.mh = Math.max(56, colH - 16 - bh); g.mw = g.mh / RATIO; g.mx = L + (colW - g.mw) / 2; groupH = g.mh + 16 + bh; }
    g.my = Math.max(T, T + (colH - groupH) / 2);
    if (kind === 'done') { g.mode = 'side'; g.pt = T; g.ph = availH; }
    else if (nat && nat < availH) { g.ph = nat; g.pt = T + (availH - nat) / 2; }
    else { g.ph = availH; g.pt = T; }
    if (kind === 'hero') g.ph = Math.min(nat || availH, availH);
    return g;
  }
  if (kind === 'hero') {
    // en el móvil en vertical, la nube más contenida: el formulario es lo importante (y el teclado le quita sitio)
    const movil = W < 560 && H > W, gap = Math.max(16, H * 0.03);
    let mw = Math.min(H * (S.step === 'bye' ? 0.30 : movil ? 0.27 : 0.42) / RATIO, avW * (movil ? 0.62 : 0.74), 420), mh = mw * RATIO;
    g.bmode = W >= 640 ? 'tbl' : 'tb'; g.bw = Math.min(280, avW);
    g.hideBubble = H < 430;
    // con el bocadillo encima de la nube (pantallas estrechas), se centra el conjunto entero: bocadillo, nube y formulario
    const arriba = W < 640 && !g.hideBubble ? bubbleHeight(g.bw, false) + 12 : 0;
    const bubbleRoom = H < 520 ? 0 : Math.max(64, arriba);
    mh = clamp(availH - gap - nat - bubbleRoom, 46, mh); mw = mh / RATIO;
    const total = arriba + mh + gap + nat;
    g.my = T + arriba + Math.max(0, (availH - total) / 2 - H * 0.01);
    if (bubbleRoom && W < 640) g.my = Math.max(g.my, T + bubbleRoom - 6);
    g.mw = mw; g.mh = mh; g.mx = (W - mw) / 2;
    g.pt = g.my + mh + gap; g.ph = nat;
    g.pw = Math.min(W < 560 ? avW : 640, avW); g.pl = (W - g.pw) / 2;
    return g;
  }
  if (kind === 'done' && W >= 900) {
    g.mode = 'split';
    g.pw = Math.min(avW, DONE_MAX); g.pl = (W - g.pw) / 2; g.pt = T; g.ph = availH;
    g.lw = Math.min(440, W * 0.40);
    const head = $('#doneHead'), headH = head.offsetHeight - (parseFloat(getComputedStyle(head).paddingTop) || 0);
    const info = headH + $('#doneAct').offsetHeight + 6;
    const gap = Math.max(14, H * 0.025);
    g.mw = Math.min(g.lw * 0.58, (H * 0.30) / RATIO); g.mh = g.mw * RATIO;
    const total = g.mh + gap + info;
    g.my = T + Math.max(0, (availH - total) / 2);
    g.mx = g.pl + (g.lw - g.mw) / 2;
    g.infoPad = g.my + g.mh + gap - T;
    g.bmode = 'tbl'; g.bw = 260;
    return g;
  }
  // compacto (y «listo» en móvil vertical): nube pequeña arriba con su bocadillo
  const mh = clamp(H * 0.11, 50, 112), mw = mh / RATIO, gap = Math.max(8, H * 0.012);
  g.mh = mh; g.mw = mw;
  const topAvail = availH - mh - gap;
  if (kind === 'done') { g.mode = 'narrow'; g.ph = topAvail; g.my = T; }
  else if (nat && nat < topAvail) { g.ph = nat; g.my = T + Math.max(0, (availH - (mh + gap + nat)) / 2 - H * 0.01); }
  else { g.ph = topAvail; g.my = T; }
  g.pt = g.my + mh + gap;
  g.pw = Math.min(W < 560 ? avW : (kind === 'done' ? 760 : 780), avW); g.pl = (W - g.pw) / 2;
  const rightLimit = W - R - (g.my < 60 ? 52 : 0);
  g.mx = (W - mw) / 2;
  g.bw = Math.min(300, rightLimit - (g.mx + mw + 14));
  if (g.bw < 210) { g.bw = Math.min(300, rightLimit - L - mw - 14); g.mx = Math.max(L, (rightLimit - (mw + 14 + g.bw)) / 2 + L / 2); g.bw = Math.min(g.bw, rightLimit - (g.mx + mw + 14)); }
  g.bmode = 'tl';
  return g;
}
let G = null;
function layout() {
  const g = G = geometry();
  mascot.style.setProperty('--mx', g.mx + 'px');
  mascot.style.setProperty('--my', g.my + 'px');
  mascot.style.setProperty('--ms', g.mw / 400);
  mascot.style.opacity = g.mh < 40 ? '0' : '';
  const p = P[S.step];
  p.style.setProperty('--pl', g.pl + 'px');
  p.style.setProperty('--pw', g.pw + 'px');
  p.style.setProperty('--pt', g.pt + 'px');
  p.style.setProperty('--ph', g.ph != null ? g.ph + 'px' : 'auto');
  if (S.step === 'spec' || S.step === 'topics') {
    const vp = S.step === 'spec' ? $('#specVP') : $('#topicVP'), f = fit[S.step];
    vp.style.flex = f && f.gridH && f.natural <= g.ph + 0.5 ? `0 0 ${f.gridH}px` : '';
  }
  if (S.step === 'done') layoutDone(g);
  if ($('#toast').classList.contains('on')) placeToast();
  requestAnimationFrame(placeMoon);
  const mb = $('#mode');
  if (g.side) { mb.style.top = (g.H - g.B - 46) + 'px'; mb.style.left = g.L + 'px'; mb.style.right = 'auto'; }
  else { mb.style.top = ''; mb.style.left = ''; mb.style.right = ''; }
  placeBubble(g);
  return g;
}
function bubbleHeight(w, small) {
  bubble.classList.toggle('small', small); bubble.classList.remove('xs'); bubble.style.maxWidth = w + 'px';
  return bubble.offsetHeight;
}
function placeBubble(g = G || geometry()) {
  const small = g.bmode === 'tl' || g.bmode === 'tt', xs = g.bmode === 'tl' && g.bw < 250;
  bubble.classList.toggle('small', small); bubble.classList.toggle('xs', xs);
  bubble.style.maxWidth = Math.max(120, g.bw) + 'px';
  // en modo lateral, el bocadillo puede usar todo el alto entre el borde superior y el panel
  const room = g.pt - 4 - g.T;
  bubble.style.setProperty('--lines', g.bmode === 'tl' ? clamp(Math.floor((room - 18) / (xs ? 16.9 : 19.3)), 2, 5) : 5);
  bubble.style.visibility = g.hideBubble ? 'hidden' : '';
  const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
  let bx, by, tail = g.bmode;
  if (g.bmode === 'tt') { bx = g.mx + g.mw / 2 - bw / 2; by = g.my + g.mh + 14; bx = clamp(bx, g.L, g.L + g.colW - bw); }
  else if (g.bmode === 'tl') { bx = g.mx + g.mw + 14; by = clamp(g.my + (g.mh - bh) / 2, g.T, g.pt - 4 - bh); }
  else {
    bx = g.mx + g.mw * 0.80; by = g.my - bh * 0.45; tail = 'tbl';
    if (g.bmode === 'tb' || bx + bw > g.W - g.R) { bx = clamp(g.mx + g.mw / 2 - bw / 2, g.L, g.W - g.R - bw); by = g.my - bh - 12; tail = 'tb'; }
    if (by < g.T) by = g.T;
    if (by < g.T + 46 && bx + bw > g.W - g.R - 52) bx = Math.max(g.L, g.W - g.R - 52 - bw);
  }
  bubble.classList.remove('tb', 'tbl', 'tl', 'tt'); bubble.classList.add(tail);
  bubble.style.setProperty('--bx', bx + 'px');
  bubble.style.setProperty('--by', by + 'px');
}
// alto natural de un paso compacto (con la rejilla en su página más alta)
function computeFit(step) {
  const p = P[step];
  p.classList.add('measure');
  p.classList.remove('dense', 'denser');
  fit[step] = null;
  const vp = step === 'spec' ? $('#specVP') : step === 'topics' ? $('#topicVP') : null;
  if (vp) vp.style.flex = '';
  layout();
  let gridH = 0;
  if (step === 'spec') for (const prof of ['med', 'enf', 'otr']) gridH = Math.max(gridH, renderSpecs(prof, ''));
  if (step === 'topics') for (const c of CATS) gridH = Math.max(gridH, renderTopics(c.id));
  if (vp) vp.style.flex = `0 0 ${Math.ceil(gridH)}px`;
  p.style.setProperty('--ph', 'auto');
  fit[step] = { natural: p.offsetHeight, gridH: Math.ceil(gridH) };
  layout();
  // si aun así no cabe, compactar
  // alto real del contenido (sin transformaciones de las animaciones de entrada)
  const contentH = () => Math.max(0, ...[...p.children].filter(c => c.offsetParent === p).map(c => c.offsetTop + c.offsetHeight));
  for (const cls of ['dense', 'denser']) {
    if (contentH() <= p.clientHeight + 1 && !(vp && vp.clientHeight < 104)) break;
    p.classList.add(cls);
    if (vp) { vp.style.flex = ''; gridH = 0;
      if (step === 'spec') for (const prof of ['med', 'enf', 'otr']) gridH = Math.max(gridH, renderSpecs(prof, ''));
      if (step === 'topics') for (const c of CATS) gridH = Math.max(gridH, renderTopics(c.id));
      vp.style.flex = `0 0 ${Math.ceil(gridH)}px`; }
    p.style.setProperty('--ph', 'auto');
    fit[step] = { natural: p.offsetHeight, gridH: Math.ceil(gridH) };
    layout();
  }
  p.offsetHeight;
  p.classList.remove('measure');
}

/* ---------------- mascota ---------------- */
const eyes = $('#eyes'), eyeL = $('#eyeL'), eyeR = $('#eyeR'), squash = $('#squash'), drops = $('#drops'), bolt = $('#bolt');
let look = { x: 0, y: 0 }, target = { x: 0, y: 0 }, forced = null;
const RAD = 13;
function mascotCenter() { const r = mascot.getBoundingClientRect(); return { x: r.left + r.width * 0.58, y: r.top + r.height * 0.42 }; }
function aimAt(px, py) {
  const c = mascotCenter(); const dx = px - c.x, dy = py - c.y; const len = Math.hypot(dx, dy) || 1; const k = Math.min(1, len / 260);
  return { x: dx / len * k * RAD, y: dy / len * k * RAD };
}
addEventListener('pointermove', e => { if (!forced) target = aimAt(e.clientX, e.clientY); }, { passive: true });
(function loop() {
  const t = forced ? forced() : target;
  look.x += (t.x - look.x) * 0.12; look.y += (t.y - look.y) * 0.12;
  eyes.setAttribute('transform', `translate(${look.x.toFixed(2)} ${look.y.toFixed(2)})`);
  requestAnimationFrame(loop);
})();
const anim = (el, kf, o) => reduce ? null : el.animate(kf, o);
function blink(double = false) {
  [eyeL, eyeR].forEach(el => anim(el, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.12)' }, { transform: 'scaleX(1)' }], { duration: 170, easing: 'ease-in-out', iterations: double ? 2 : 1 }));
}
(function blinkLoop() { setTimeout(() => { blink(Math.random() < 0.22); blinkLoop(); }, (S.night ? 3800 : 2400) + Math.random() * 3600); })();
function wink() { anim(eyeR, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.1)', offset: .3 }, { transform: 'scaleX(.1)', offset: .6 }, { transform: 'scaleX(1)' }], { duration: 420, easing: 'ease-in-out' }); }
function happy() { [eyeL, eyeR].forEach(el => anim(el, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.5)', offset: .25 }, { transform: 'scaleX(.5)', offset: .75 }, { transform: 'scaleX(1)' }], { duration: 1100, easing: 'ease-in-out' })); }
function surprised() { [eyeL, eyeR].forEach(el => anim(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: .3 }, { transform: 'scale(1)' }], { duration: 520, easing: 'cubic-bezier(.34,1.56,.64,1)' })); }
function hop(big = false) {
  const h = big ? -60 : -24;
  anim(squash, [{ transform: 'translateY(0) scale(1,1)' }, { transform: 'translateY(0) scale(1.06,.92)', offset: .14 }, { transform: `translateY(${h}px) scale(.95,1.07)`, offset: .45 },
    { transform: 'translateY(0) scale(1.07,.91)', offset: .78 }, { transform: 'translateY(0) scale(1,1)' }], { duration: big ? 820 : 560, easing: 'cubic-bezier(.3,.7,.3,1)' });
}
function shake() {
  anim(squash, [{ transform: 'translateX(0)' }, { transform: 'translateX(-16px) rotate(-3deg)' }, { transform: 'translateX(14px) rotate(3deg)' },
    { transform: 'translateX(-9px) rotate(-1.5deg)' }, { transform: 'translateX(0)' }], { duration: 520, easing: 'ease-out' });
}
function shiver() { anim(squash, [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 260 }); }
function dropOne(size = 1, speed = 1, color = 'var(--blue)') {
  if (reduce) return;
  const d = document.createElement('i'); d.className = 'drop'; d.style.background = color;
  d.style.width = 9 * size + 'px'; d.style.height = 15 * size + 'px';
  d.style.left = (20 + Math.random() * 60) + '%'; d.style.top = (70 + Math.random() * 8) + '%';
  drops.appendChild(d);
  const a = d.animate([{ transform: 'translateY(0) scale(.6)', opacity: 0 }, { transform: 'translateY(14px) scale(1)', opacity: 1, offset: .15 },
    { transform: `translateY(${110 + Math.random() * 60}px) scale(.9)`, opacity: 0 }], { duration: (800 + Math.random() * 500) * speed, easing: 'cubic-bezier(.55,0,.85,.4)' });
  a.onfinish = () => d.remove();
}
function rain(n = 7) { if (reduce) return; for (let i = 0; i < n; i++) setTimeout(() => dropOne(), i * 90 + Math.random() * 120); }
let wxTimer = null, flashTimer = null;
function weather(level) {
  clearInterval(wxTimer); clearInterval(flashTimer); wxTimer = flashTimer = null;
  if (reduce || level == null || level < 0) return;
  const cfg = [{ every: 420, size: .7, speed: 1.5 }, { every: 140, size: 1, speed: 1 }, { every: 65, size: 1.12, speed: .8 }][level];
  wxTimer = setInterval(() => dropOne(cfg.size, cfg.speed), cfg.every);
  if (level === 2) { lightning(); flashTimer = setInterval(lightning, 3400); }
}
function lightning() {
  if (reduce) return;
  const f = $('#flash'), peak = S.night ? 0.16 : 0.30;
  f.animate([{ opacity: 0 }, { opacity: peak, offset: .1 }, { opacity: 0, offset: .3 }, { opacity: peak * .6, offset: .45 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' });
  bolt.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)', offset: .15 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: 650, easing: 'ease-out' });
  shiver();
}
function zz() {
  if (reduce) return;
  const z = document.createElement('i'); z.className = 'zz'; z.textContent = 'z';
  z.style.left = '78%'; z.style.top = '6%'; z.style.fontSize = (18 + Math.random() * 12) + 'px';
  drops.appendChild(z);
  const a = z.animate([{ transform: 'translate(0,0) rotate(-10deg)', opacity: 0 }, { opacity: .9, offset: .2 }, { transform: `translate(${30 + Math.random() * 30}px,-${70 + Math.random() * 40}px) rotate(12deg)`, opacity: 0 }],
    { duration: 2200, easing: 'ease-out' });
  a.onfinish = () => z.remove();
}
function confetti() {
  if (reduce) return;
  const fx = $('#fx'); const r = mascot.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height * 0.5;
  const cols = ['#1084FC', '#FF9600', '#0A2A5E', '#6FB6FF', '#FFC266'];
  for (let i = 0; i < 48; i++) {
    const p = document.createElement('i'); p.className = 'fxp';
    const s = 6 + Math.random() * 8, kind = i % 3;
    p.style.width = s + 'px'; p.style.height = (kind === 0 ? s * 1.5 : s) + 'px';
    p.style.background = S.night && i % 5 === 2 ? '#FFFFFF' : cols[i % cols.length];
    p.style.borderRadius = kind === 0 ? '50% 50% 50% 50%/62% 62% 38% 38%' : kind === 1 ? '50%' : '3px';
    fx.appendChild(p);
    const ang = (-Math.PI / 2) + (Math.random() - 0.5) * Math.PI * 1.5, v = 160 + Math.random() * 260;
    const tx = Math.cos(ang) * v, ty = Math.sin(ang) * v;
    const a = p.animate([
      { transform: `translate(${cx}px,${cy}px) scale(.4) rotate(0deg)`, opacity: 1 },
      { transform: `translate(${cx + tx}px,${cy + ty}px) scale(1) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: .55 },
      { transform: `translate(${cx + tx * 1.15}px,${cy + ty + 260}px) scale(.8) rotate(${Math.random() * 720}deg)`, opacity: 0 }],
      { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.2,.75,.35,1)' });
    a.onfinish = () => p.remove();
  }
}
mascot.addEventListener('click', () => {
  wake(); hop(true); rain(8); happy(); buzz(10);
  say(S.night && Math.random() < .4 ? 'Shh… estaba echando una cabezadita.' : FUN[funI++ % FUN.length]);
});
let funI = 0;

/* ---------------- bocadillo, avisos y vibración ---------------- */
let sayTimer = null;
function say(text) {
  clearTimeout(sayTimer);
  bubbleText.textContent = text;
  bubble.classList.add('on');
  bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
  placeBubble();
}
let toastTimer = null;
function toast(text, undo) {
  const t = $('#toast'), b = $('#toastBtn');
  $('#toastText').textContent = text;
  b.hidden = !undo; b.onclick = () => { hideToast(); undo && undo(); };
  placeToast();
  t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, undo ? 5200 : 3200);
}
function hideToast() { $('#toast').classList.remove('on'); }
// Abajo si hay hueco; si pisaría el contenido, justo encima de la fila de acciones; en apaisado, arriba en la columna de la nube
function placeToast() {
  const t = $('#toast'), s = t.style, g = G; if (!g) return;
  t.classList.toggle('side', !!g.side);
  s.top = ''; s.bottom = ''; s.left = ''; s.maxWidth = '';
  if (g.side) { s.left = (g.L + g.colW / 2) + 'px'; s.top = g.T + 'px'; s.bottom = 'auto'; s.maxWidth = g.colW + 'px'; return; }
  const p = P[S.step], th = t.offsetHeight, ar = $('#app').getBoundingClientRect();
  const bottomTop = ar.height - parseFloat(getComputedStyle(t).bottom) - th;
  const kids = [...p.children].filter(c => c.offsetParent && !c.hidden);
  const contentBottom = Math.max(0, ...kids.map(c => c.getBoundingClientRect().bottom - ar.top));
  if (bottomTop >= contentBottom + 6) return;
  const act = p.querySelector('.actions, .done-actions');
  if (act) { s.top = Math.max(g.T, act.getBoundingClientRect().top - ar.top - th - 10) + 'px'; s.bottom = 'auto'; }
}

/* ---------------- día / noche ---------------- */
function buildSky() {
  const sky = $('#sky'); if (sky.dataset.built) return; sky.dataset.built = '1';
  for (let i = 0; i < 70; i++) {
    const s = document.createElement('i'); s.className = 'star';
    const z = 1 + Math.random() * 1.8;
    Object.assign(s.style, { left: Math.random() * 100 + '%', top: Math.random() * 100 + '%', width: z + 'px', height: z + 'px',
      animationDelay: (Math.random() * 4).toFixed(2) + 's', animationDuration: (2.6 + Math.random() * 3).toFixed(2) + 's' });
    sky.appendChild(s);
  }
  const moon = $('#moon'); moon.style.left = '7%'; moon.style.top = '8%';
}
// la luna se retira si choca con texto o controles (p. ej. en móvil, junto al título)
function placeMoon() {
  const m = $('#moon'); if (!m) return;
  const W = innerWidth, H = innerHeight, x = W * 0.07, y = H * 0.08;
  const box = { l: x - 12, t: y - 2, r: x + 48, b: y + 56 };
  const p = P[S.step];
  const els = [...$$('h2, .sub, .field, .consent, .hint, .controls, .meter, .tabs, .gridvp, .pager, .levels, .prefs, .summary, .reasons, .actions, .done-actions, .cap, .phone, .again, .thanks', p)];
  if (bubble.classList.contains('on') && bubble.style.visibility !== 'hidden') els.push(bubble);
  const hit = els.some(el => { if (el.closest('[hidden]')) return false; const r = el.getBoundingClientRect(); return r.width && !(r.right < box.l || r.left > box.r || r.bottom < box.t || r.top > box.b); });
  m.classList.toggle('hide', hit);
}
let shootTimer = null;
function shootingStars(on) {
  clearTimeout(shootTimer);
  if (!on || reduce) return;
  shootTimer = setTimeout(function go() {
    const sky = $('#sky'); const s = document.createElement('i'); s.className = 'shoot';
    s.style.left = (30 + Math.random() * 60) + '%'; s.style.top = (4 + Math.random() * 30) + '%';
    sky.appendChild(s);
    const a = s.animate([{ transform: 'translate(0,0) rotate(-24deg)', opacity: 0 }, { opacity: 1, offset: .2 }, { transform: 'translate(-320px,150px) rotate(-24deg)', opacity: 0 }], { duration: 1100, easing: 'ease-out' });
    a.onfinish = () => s.remove();
    if (S.night) shootTimer = setTimeout(go, 6000 + Math.random() * 6000);
  }, 2500);
}
function setTheme(night, byUser) {
  S.night = night;
  document.documentElement.dataset.theme = night ? 'night' : 'day';
  $('meta[name="theme-color"]').setAttribute('content', night ? '#071229' : '#FFFFFF');
  const m = $('#mode');
  m.innerHTML = night ? ICON.sun : ICON.moon;
  m.setAttribute('aria-label', night ? 'Activar modo día' : 'Activar modo noche');
  m.setAttribute('aria-pressed', String(night));
  if (night) buildSky();
  shootingStars(night);
  if (S.step === 'done') renderPreview();
  if (byUser) { buzz(8); say(night ? 'Modo noche. ¡Ánimo con el turno!' : '¡Buenos días! Arriba esas nubes.'); hop(); }
  armIdle();
}
$('#mode').addEventListener('click', () => setTheme(!S.night, true));

/* ---------------- inactividad: cabezadas y avisos ---------------- */
let idleT = null, zzT = null;
function wake() { app.dataset.sleepy = '0'; clearInterval(zzT); zzT = null; armIdle(); }
function armIdle() {
  clearTimeout(idleT);
  idleT = setTimeout(() => {
    if (S.step !== 'email' || document.activeElement === $('#email')) return;
    if (S.night) { app.dataset.sleepy = '1'; say('Zzz…'); zzT = setInterval(zz, 1800); zz(); }
    else { say('Llueven novedades… ¿te apuntas?'); rain(6); hop(); }
  }, S.night ? 6000 : 8000);
}
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, () => { if (app.dataset.sleepy === '1') { wake(); say('¡Uy! Ya estoy despierta. ¿Seguimos?'); } else armIdle(); }, { passive: true }));

/* ---------------- navegación ---------------- */
function go(step, opts = {}) {
  const prev = P[S.step];
  hideToast();
  weather(-1); app.dataset.sad = step === 'bye' ? '1' : '0';
  if (step !== S.step) {
    prev.classList.remove('active'); prev.classList.add('leaving'); prev.inert = true;
    setTimeout(() => prev.classList.remove('leaving'), 650);
  }
  S.step = step; app.dataset.step = step;
  const p = P[step]; p.inert = false;
  p.classList.toggle('editing', !!S.edit);
  if (step === 'spec') prepareSpec();
  if (step === 'topics') { renderMeter(); renderTabs(); prepareTopics(); }
  if (step === 'level') renderLevels();
  if (step === 'done') renderDone();
  if (step === 'prefs') renderPrefs();
  if (step === 'bye') renderBye();
  if (KIND[step] === 'compact') computeFit(step);
  layout();
  if (step === 'spec') renderSpecs();
  if (step === 'topics') renderTopics();
  if (step === 'done') layout();
  requestAnimationFrame(() => {
    p.classList.add('active');
    if (step === 'level') setTimeout(() => S.step === 'level' && weather(S.level), 500);
    const h = p.querySelector('h2'); if (h && !opts.noFocus && document.activeElement !== $('#q')) setTimeout(() => S.step === step && h.focus({ preventScroll: true }), 700);
    setTimeout(placeMoon, 720);
  });
}
$$('[data-back]').forEach(b => b.addEventListener('click', () => {
  buzz(6);
  if (S.edit) { cancelEdit(); return; }
  if (S.step === 'spec') { go('email'); say('¿Cambiamos el correo?'); }
  else if (S.step === 'topics') { go('spec'); say('Sin prisa. ¿Cuál es tu especialidad?'); }
  else if (S.step === 'level') { go('topics'); say('¿Retocamos tus temas?'); }
}));
function startEdit(kind) { S.edit = kind; S.snap = { spec: S.spec, topics: [...S.topics], prof: S.prof }; }
function cancelEdit() { Object.assign(S, { spec: S.snap.spec, topics: S.snap.topics, prof: S.snap.prof }); S.edit = null; go('prefs'); say('Sin cambios. Todo como estaba.'); }
function finishEdit(msg) { S.edit = null; sincronizar({ prof: S.prof, especialidad: S.spec, temas: S.topics }); go('prefs'); toast(msg); happy(); hop(); buzz([10, 30, 10]); }

/* ---------------- 1 · correo ---------------- */
const email = $('#email'), field = $('#field'), hint = $('#emailHint'), consent = $('#consent');
if (ENSAYO) hint.textContent = 'Modo ensayo: no se guarda nada ni se envía ningún correo.';
const HINT0 = hint.textContent;
const measureCtx = document.createElement('canvas').getContext('2d');
email.addEventListener('focus', () => {
  wake(); say('¿Me dejas tu correo del hospital?');
  forced = () => { const r = email.getBoundingClientRect(); measureCtx.font = '16px Inter, sans-serif';
    const w = Math.min(measureCtx.measureText(email.value).width, r.width); return aimAt(r.left + w, r.top + r.height / 2); };
  setTimeout(() => window.scrollTo(0, 0), 60);
});
email.addEventListener('blur', () => { forced = null; setTimeout(() => window.scrollTo(0, 0), 60); });
let hadAt = false;
email.addEventListener('input', () => {
  field.classList.remove('error'); hint.classList.remove('err'); hint.textContent = HINT0;
  const has = email.value.includes('@'); if (has && !hadAt) { surprised(); } hadAt = has;
});
consent.addEventListener('change', () => {
  $('#consentWrap').classList.remove('error');
  if (consent.checked) { wink(); buzz(8); if (hint.classList.contains('err')) { hint.classList.remove('err'); hint.textContent = HINT0; } }
});
$('#p-email').addEventListener('submit', async e => {
  e.preventDefault();
  const v = email.value.trim().toLowerCase();
  const fail = (msg, bubbleMsg, el = field) => {
    el.classList.remove('error'); void el.offsetWidth; el.classList.add('error');
    hint.textContent = msg; hint.classList.add('err'); say(bubbleMsg); shake(); rain(9); buzz(30);
  };
  if (!v) return fail('Introduzca su correo corporativo para continuar.', '¡Necesito tu correo para mandarte las novedades!');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return fail('El formato del correo electrónico no es válido.', 'Mmm… ese correo no me cuadra.');
  const dom = v.split('@')[1];
  if (!ENSAYO && !DOMAINS.some(d => dom === d || dom.endsWith('.' + d))) return fail(`Utilice su correo corporativo (…@${DOMAINS[0]}).`, 'Solo puedo escribir a correos del hospital.');
  // con servidor: si el correo ya está suscrito, le llega un código para entrar en sus preferencias (sin repetir el alta)
  if (ONLINE.activo) {
    const btn = $('#p-email button[type=submit]'); if (btn.disabled) return;
    btn.disabled = true;
    try { if (await accesoOnline(v)) return; }
    catch (err) { return fail(err.message, 'Uy, ahora mismo no puedo comprobar tu correo.'); }
    finally { btn.disabled = false; }
  }
  if (!consent.checked) return fail('Debe aceptar la casilla de consentimiento para recibir el boletín.', 'Antes, marca la casilla de privacidad.', $('#consentWrap'));
  S.email = v; forced = null; email.blur();
  happy(); hop(); rain(5); buzz([10, 30, 10]);
  say('¡Genial! ¿Cuál es tu especialidad?');
  setTimeout(() => go('spec'), 380);
});

/* ---------------- superposiciones ---------------- */
let lastFocus = null;
function openOverlay(id) { lastFocus = document.activeElement; const o = $('#' + id); o.classList.add('on'); setTimeout(() => (o.querySelector('[data-close]') || o).focus({ preventScroll: true }), 60); }
function closeOverlay(id) { $('#' + id).classList.remove('on'); if (lastFocus) lastFocus.focus({ preventScroll: true }); }
$$('.overlay').forEach(o => {
  o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-close]')) closeOverlay(o.id); });
});
addEventListener('keydown', e => { if (e.key === 'Escape') $$('.overlay.on').forEach(o => closeOverlay(o.id)); });
// dentro de la ponencia, el mando de presentaciones (Av Pág / Re Pág) sigue pasando de capítulo aunque el foco esté aquí,
// y solo eso: se recoge antes que nadie (captura) para que la lista de especialidades no pase de página a la vez
if (ENSAYO && window.parent !== window) addEventListener('keydown', e => { if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); e.stopPropagation(); parent.postMessage({ nuberu: 'tecla', tecla: e.key }, '*'); } }, true);
// …y sigue su tema (día o noche) sin recargarse
if (ENSAYO && window.parent !== window) addEventListener('message', e => { if (e.source === parent && e.data?.nuberu === 'tema') setTheme(!!e.data.noche); });
$('#openPrivacy').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openOverlay('privacy'); });

/* ---------------- paginación sin scroll ---------------- */
function paginate(key, vp, grid, pagerEl, items, render, onEmpty) {
  grid.innerHTML = '';
  if (!items.length) { grid.innerHTML = `<div class="empty">${onEmpty}</div>`; S.pages[key] = [[0, 0]]; S.page[key] = 0; drawPager(key, pagerEl, vp, grid); return 60; }
  items.forEach((it, i) => grid.appendChild(render(it, i)));
  const els = [...grid.children], vpH = vp.clientHeight;
  const rows = [];
  els.forEach((el, i) => { const t = el.offsetTop; const last = rows[rows.length - 1];
    if (last && Math.abs(last.top - t) < 2) { last.end = i + 1; last.bottom = Math.max(last.bottom, t + el.offsetHeight); }
    else rows.push({ top: t, start: i, end: i + 1, bottom: t + el.offsetHeight }); });
  const pages = []; let cur = null, tallest = 0;
  rows.forEach(r => {
    if (!cur) { cur = { start: r.start, end: r.end, top: r.top, bottom: r.bottom }; return; }
    if (r.bottom - cur.top + 10 > vpH) { pages.push([cur.start, cur.end]); tallest = Math.max(tallest, cur.bottom - cur.top); cur = { start: r.start, end: r.end, top: r.top, bottom: r.bottom }; }
    else { cur.end = r.end; cur.bottom = r.bottom; }
  });
  if (cur) { pages.push([cur.start, cur.end]); tallest = Math.max(tallest, cur.bottom - cur.top); }
  S.pages[key] = pages; S.page[key] = Math.min(S.page[key], pages.length - 1);
  showPage(key, grid, false); drawPager(key, pagerEl, vp, grid);
  return tallest + 12;
}
function showPage(key, grid, animate = true, dir = 1) {
  const [a, b] = S.pages[key][S.page[key]] || [0, 0];
  [...grid.children].filter(el => !el.classList.contains('empty')).forEach((el, i) => { const on = i >= a && i < b; el.hidden = !on; if (on) el.style.setProperty('--i', i - a); });
  if (animate) anim(grid, [{ opacity: 0, transform: `translateX(${24 * dir}px)` }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' });
}
function drawPager(key, pagerEl, vp, grid) {
  const n = S.pages[key].length, cur = S.page[key];
  pagerEl.classList.toggle('on', n > 1);
  pagerEl.innerHTML = n > 1 ? `<button type="button" aria-label="Página anterior" ${cur === 0 ? 'disabled' : ''}>${ICON.left}</button>
    ${n > 7 ? `<span class="pnum" aria-live="polite">${cur + 1} / ${n}</span>` : `<div class="dots" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i === cur ? 'on' : ''}"></i>`).join('')}</div>`}
    <button type="button" aria-label="Página siguiente" ${cur === n - 1 ? 'disabled' : ''}>${ICON.right}</button>` : '';
  const [prev, next] = pagerEl.querySelectorAll('button');
  const move = d => { const t = S.page[key] + d; if (t < 0 || t >= n) return; S.page[key] = t; buzz(6); showPage(key, grid, true, d); drawPager(key, pagerEl, vp, grid); };
  if (prev) { prev.onclick = () => move(-1); next.onclick = () => move(1); }
  vp.onpointerdown = e => { const x0 = e.clientX, y0 = e.clientY; vp.onpointerup = ev => { const dx = ev.clientX - x0, dy = ev.clientY - y0; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1); vp.onpointerup = null; }; };
  vp.onkeydown = e => { if (e.key === 'PageDown') move(1); if (e.key === 'PageUp') move(-1); };
}

/* ---------------- 2 · especialidad ---------------- */
const seg = $('#seg'), segInd = $('#segInd'), q = $('#q'), specGrid = $('#specGrid'), specVP = $('#specVP');
function moveInd() { const b = seg.querySelector('[aria-selected="true"]'); segInd.style.width = b.offsetWidth + 'px'; segInd.style.transform = `translateX(${b.offsetLeft - 4}px)`; segInd.style.left = '4px'; }
function prepareSpec() {
  $$('button', seg).forEach(x => x.setAttribute('aria-selected', String(x.dataset.prof === S.prof)));
  q.value = S.q;
  P.spec.querySelector('[data-back] .bl').textContent = S.edit ? 'Cancelar' : 'Atrás';
  P.spec.querySelector('h2').textContent = S.edit ? 'Cambiar de especialidad' : 'Seleccione su especialidad';
}
seg.addEventListener('click', e => {
  const b = e.target.closest('button[data-prof]'); if (!b || b.dataset.prof === S.prof) return;
  S.prof = b.dataset.prof; S.page.spec = 0; buzz(6);
  $$('button', seg).forEach(x => x.setAttribute('aria-selected', String(x === b)));
  moveInd(); renderSpecs();
  say({ med: 'Elige tu especialidad médica.', enf: 'Especialidad EIR o tu unidad: ¡vale todo!', otr: 'Fisio, farmacia, técnicos… ¡aquí cabe todo el hospital!' }[S.prof]);
});
q.addEventListener('input', () => { S.q = q.value; S.page.spec = 0; renderSpecs(); });
q.addEventListener('focus', () => { forced = () => { const r = q.getBoundingClientRect(); return aimAt(r.left + r.width / 2, r.top); }; });
q.addEventListener('blur', () => { forced = null; });
q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const first = specGrid.querySelector('.chip:not([hidden])'); if (first) first.click(); } });
function renderSpecs(prof = S.prof, query = S.q) {
  moveInd();
  const list = LISTS[prof].filter(s => !query || norm(s.n).includes(norm(query)));
  $('#qCount').textContent = list.length;
  return paginate('spec', specVP, specGrid, $('#specPager'), list, s => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(S.spec === s.n));
    b.innerHTML = `${s.eir ? '<span class="tag" title="Especialidad oficial (EIR)">EIR</span>' : ''}<span>${esc(s.n)}</span>`;
    b.addEventListener('click', () => pickSpec(s.n, b));
    return b;
  }, 'No encuentro esa especialidad. Prueba con otra palabra.');
}
function pickSpec(n, el) {
  S.spec = n; buzz(10);
  $$('.chip', specGrid).forEach(c => c.setAttribute('aria-checked', String(c === el)));
  const removed = S.topics.filter(t => overlaps(t));
  S.topics = S.topics.filter(t => !overlaps(t));
  happy(); hop();
  if (S.edit === 'spec') { setTimeout(() => finishEdit(removed.length ? `Especialidad actualizada. Se ha retirado «${removed[0]}», ya incluido en ella.` : 'Especialidad actualizada'), 450); return; }
  say(`¡${nice(n)}! Buena elección.`);
  setTimeout(() => go('topics'), 520);
}

/* ---------------- 3 · temas ---------------- */
const tabsEl = $('#tabs'), topicGrid = $('#topicGrid'), topicVP = $('#topicVP');
function prepareTopics() {
  P.topics.querySelector('[data-back] .bl').textContent = S.edit ? 'Cancelar' : 'Atrás';
  $('#toLevel').textContent = S.edit ? 'Guardar' : 'Siguiente';
  P.topics.querySelector('h2').textContent = S.edit ? 'Editar temas' : 'Temas de interés';
}
function renderMeter(bump = false) {
  const k = S.topics.length, sp = short(S.spec);
  $('#sub-topics').innerHTML = `La mitad del boletín será de <b>${esc(S.spec)}</b>. Para el resto, elija hasta ${MAX} temas.`;
  const cells = $('#cells');
  if (!cells.children.length) cells.innerHTML = Array.from({ length: 10 }, (_, i) => `<div class="cell ${i < 5 ? 'spec' : 'free'}">${i === 0 ? ICON.lock : i >= 5 ? ICON.check : ''}</div>`).join('');
  [...cells.children].slice(5).forEach((c, i) => { c.classList.toggle('on', i < k); c.classList.toggle('auto', k === 0); });
  $('#lblA').innerHTML = `<span class="nm">${esc(sp)}</span><span class="pc">· 50 % fijo</span>`;
  $('#lblB').textContent = k === 0 ? 'Sin temas adicionales' : `Temas · ${k}/${MAX}`;
  $('#meter').setAttribute('aria-label', `5 de 10 noticias de ${S.spec}; ${k === 0 ? 'las otras 5 también' : `las otras 5 repartidas entre ${k} temas`}.`);
  if (bump) { const m = $('#meter'); m.classList.remove('bump'); void m.offsetWidth; m.classList.add('bump'); }
}
function renderTabs() {
  tabsEl.innerHTML = '';
  CATS.forEach(c => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tab'; b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(S.cat === c.id));
    const n = S.topics.filter(t => c.t.includes(t)).length;
    b.setAttribute('aria-label', c.n);
    // nombre corto para el modo compacto (icono arriba, nombre debajo)
    b.innerHTML = `${catSvg(c.id)}<span class="tl">${c.n}</span><span class="tc">${c.n.replace(/^Cultura y ocio$/, 'Ocio')}</span><span class="n ${n ? 'on' : ''}">${n || ''}</span>`;
    b.addEventListener('click', () => { if (S.cat === c.id) return; S.cat = c.id; S.page.topic = 0; buzz(6); renderTabs(); renderTopics(); });
    tabsEl.appendChild(b);
  });
}
function renderTopics(catId = S.cat) {
  const cat = CATS.find(c => c.id === catId);
  return paginate('topic', topicVP, topicGrid, $('#topicPager'), cat.t, t => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip topic';
    const incl = overlaps(t);
    if (incl) { b.classList.add('incl'); b.setAttribute('aria-disabled', 'true'); b.title = 'Ya incluido en su especialidad'; }
    b.setAttribute('aria-pressed', String(S.topics.includes(t)));
    b.innerHTML = `<span class="tick">${ICON.check}</span><span>${esc(t)}${incl ? ' <small>· ya incluido</small>' : ''}</span>`;
    b.addEventListener('click', () => toggleTopic(t, b, incl));
    return b;
  }, '');
}
function toggleTopic(t, el, incl) {
  if (incl) { say('Ese ya te llega con tu especialidad.'); buzz(15); return; }
  const i = S.topics.indexOf(t);
  if (i >= 0) { S.topics.splice(i, 1); el.setAttribute('aria-pressed', 'false'); buzz(6); }
  else {
    if (S.topics.length >= MAX) {
      el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope');
      renderMeter(true); shake(); buzz(30);
      say(`Máximo ${MAX}: la otra mitad es de tu especialidad. ¡Palabra de Nuberu!`);
      return;
    }
    S.topics.push(t); el.setAttribute('aria-pressed', 'true'); hop(); buzz(10);
    anim(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(.34,1.56,.64,1)' });
  }
  renderMeter(); updateTabCounts();
  const k = S.topics.length;
  if (k === MAX) { happy(); say(`¡Completo! 5 de ${nice(S.spec)} y 5 de tus temas.`); }
  else if (k === 1 && i < 0) say('¡Anotado! Puedes elegir hasta 5.');
}
function updateTabCounts() {
  $$('.tab', tabsEl).forEach((b, idx) => { const n = S.topics.filter(t => CATS[idx].t.includes(t)).length, el = b.querySelector('.n'); el.textContent = n || ''; el.classList.toggle('on', n > 0); });
}
$('#toLevel').addEventListener('click', () => {
  if (S.edit === 'topics') { finishEdit(S.topics.length ? 'Temas guardados' : 'Sin temas adicionales: todo el contenido será de su especialidad'); return; }
  buzz(8); go('level');
  say(S.topics.length ? '¡Buenos temas! Último paso.' : 'Sin temas extra: todo de tu especialidad. Último paso.');
});

/* ---------------- 4 · nivel ---------------- */
function renderLevels() {
  const box = $('#levels');
  box.innerHTML = LEVELS.map((l, i) => `<button type="button" class="lvl" role="radio" aria-checked="${S.level === i}" data-lv="${i}">
      <span class="ck">${ICON.check}</span>${wx(i)}
      <span class="tx"><span class="nm">${l.n}</span>${l.badge ? `<span class="badge">${l.badge}</span>` : ''}<br><span class="lv">${l.lv}</span><br><span class="ds">${l.ds}</span></span></button>`).join('');
  $$('.lvl', box).forEach(b => b.addEventListener('click', () => setLevel(+b.dataset.lv, true)));
  box.onkeydown = e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault(); const d = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
    setLevel(clamp(S.level + d, 0, 2), true); box.querySelector(`[data-lv="${S.level}"]`).focus();
  };
}
function setLevel(i, talk) {
  S.level = i;
  $$('.lvl').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.lv === i)));
  if (talk) { say(LEVELS[i].say); buzz(i === 2 ? [10, 40, 18] : 8); if (S.step === 'level' || S.step === 'prefs') weather(i); }
}
$('#subscribe').addEventListener('click', () => {
  if (ONLINE.activo) { suscribirOnline(); return; }
  S.subscribed = true; buzz([10, 30, 10, 30, 20]);
  go('done');
  setTimeout(() => { hop(true); happy(); confetti(); say('¡Hecho! Te escribo el lunes.'); }, 380);
});

/* ---------------- 5 · listo + vista previa ---------------- */
function nextMonday() {
  const d = new Date(); const add = ((8 - d.getDay()) % 7) || 7; d.setDate(d.getDate() + add);
  const s = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function renderDone() {
  $('#t-done').textContent = ENSAYO ? '¡Así de fácil!' : ONLINE.activo && !S.confirmada ? '¡Ya casi está!' : 'Suscripción confirmada';
  $('#sub-done').innerHTML = ENSAYO ? 'Era un ensayo: no se ha guardado nada ni se enviará ningún correo.'
    : ONLINE.activo && !S.confirmada
    ? `Confirme <b>${esc(S.email)}</b> con el enlace que le hemos enviado para recibirlo cada lunes.`
    : `Recibirá el boletín en <b>${esc(S.email)}</b> cada lunes a primera hora${ONLINE.activo ? '. El primero, ahora mismo' : ''}.`;
  $('#summary').innerHTML = `<span class="pill s" style="--i:0">${ICON.lock}${esc(S.spec)}</span><span class="pill l" style="--i:1">${LEVELS[S.level].n}</span>` +
    S.topics.map((t, i) => `<span class="pill t" style="--i:${i + 2}">${esc(t)}</span>`).join('');
  renderPreview();
}
// el panel «listo» tiene tres disposiciones: split (escritorio), narrow (móvil vertical) y side (móvil horizontal)
function restructureDone(mode) {
  const p = P.done, head = $('#doneHead'), act = $('#doneAct'), box = $('#previewBox'), col = $('#doneCol');
  p.classList.remove('split', 'narrow', 'side'); p.classList.add(mode);
  if (mode === 'side') col.append(head, act);
  else { p.insertBefore(head, box); p.insertBefore(act, col); }
}
function layoutDone(g) {
  const p = P.done;
  if (p.dataset.mode !== g.mode) { restructureDone(g.mode); p.dataset.mode = g.mode; }
  if (g.mode === 'split') { p.style.setProperty('--lw', g.lw + 'px'); p.style.setProperty('--infoPad', g.infoPad + 'px'); }
  $('#summary').hidden = g.mode === 'narrow' || (g.mode === 'side' && g.H < 400);
  $('#sub-done').hidden = g.mode === 'side' && g.H < 420;
  requestAnimationFrame(scalePhone);
}
function scalePhone() {
  // móvil en vertical: sin marco ni escala, el boletín a tamaño de lectura (lo maqueta el CSS de .p-done.narrow)
  if (P.done.classList.contains('narrow')) {
    $('#previewBox .cap').style.top = '0px';
    if (ONLINE.activo && S.boletin && !S.generando) renderPreviewReal();
    return;
  }
  const box = $('#previewBox'); const w = box.clientWidth, h = box.clientHeight - 18;
  // si el móvil entero quedaría diminuto, se acorta la pantalla (las noticias se funden) para ganar tamaño de letra
  let ph = 620, k = Math.min(w / 320, h / ph);
  if (k < 0.72) { ph = clamp(h / 0.72, 470, 620); k = Math.min(w / 320, h / ph); }
  const phone = $('#phone'), kk = clamp(k, 0.3, 1.25);
  phone.style.setProperty('--k', kk.toFixed(3));
  phone.style.setProperty('--phh', Math.round(ph) + 'px');
  $('#previewBox .cap').style.top = Math.max(0, box.clientHeight / 2 + 9 - ph * kk / 2 - 20) + 'px';
  if (ONLINE.activo && S.boletin && !S.generando) renderPreviewReal(); // con el tamaño ya fijado, solo las noticias que caben enteras
}
function renderPreview() {
  if (ONLINE.activo && (S.generando || S.boletin)) { renderPreviewReal(); return; }
  $('#previewBox .cap').textContent = 'Vista previa ilustrativa e interactiva';
  const sp = short(S.spec), full = nice(S.spec), k = S.topics.length, t = LV_TEXT[S.level];
  const items = [
    { tag: sp, o: false, meta: 'Ejemplo · 2 min', title: `Lo más relevante de la semana en ${full}` },
    k ? { tag: S.topics[0], o: true, meta: 'Ejemplo · 3 min', title: `${S.topics[0]}: la novedad de la semana` } : { tag: sp, o: false, meta: 'Ejemplo · 3 min', title: `${full}: el estudio más comentado` },
    k > 1 ? { tag: S.topics[1], o: true, meta: 'Ejemplo · 2 min', title: `${S.topics[1]}: lo que dice la última revisión` } : { tag: sp, o: false, meta: 'Ejemplo · 2 min', title: `La guía que conviene repasar en ${full}` },
  ];
  $('#screen').innerHTML = `<div class="notch"></div>
    <div class="ml-top"><div class="ml-head">${MINI_CLOUD}<div><b>Nuberu semanal</b><span>${nextMonday()} · 8:00</span></div></div>
    <div class="ml-hi">¡Buenos días! Esta semana te traigo <b>10 novedades</b>${k ? `: 5 de ${esc(full)} y 5 de tus temas.` : ` de ${esc(full)}.`}</div>
    <div class="ml-tags"><span>Nivel: ${LEVELS[S.level].n}</span>${S.topics.slice(0, 1).map(x => `<span class="o">${esc(x)}</span>`).join('')}${k > 1 ? `<span class="o">+${k - 1} temas</span>` : ''}</div></div>
    <div class="ml-list">${items.map(n => `<div class="news"><div class="m"><i class="${n.o ? 'o' : ''}">${esc(n.tag)}</i><em>${n.meta}</em></div><b>${esc(n.title)}</b><p>${t}</p><div class="src">Leer la fuente${ICON.arrow}</div></div>`).join('')}</div>
    <div class="ml-bottom"><div class="ml-more">+ 7 novedades más</div>
    <div class="ml-quiz">${ICON.bolt}Pregunta relámpago: ¿te atreves?</div>
    <div class="ml-btns ml-pulse">
      <button type="button" data-act="up" ${S.level === 2 ? 'disabled style="opacity:.5"' : ''}>${ICON.up}Más complejo</button>
      <button type="button" data-act="down" ${S.level === 0 ? 'disabled style="opacity:.5"' : ''}>${ICON.down}Más sencillo</button>
      <button type="button" class="o" data-act="add">${ICON.plus}Añadir tema</button></div>
    <div class="ml-foot">Resúmenes generados con IA a partir de las fuentes enlazadas.<br><button type="button" data-act="unsub">Darte de baja</button></div></div>`;
  $$('#screen [data-act]').forEach(b => b.addEventListener('click', () => previewAction(b.dataset.act)));
}
function previewAction(a) {
  buzz(10);
  if (a === 'up' || a === 'down') {
    const nl = clamp(S.level + (a === 'up' ? 1 : -1), 0, 2);
    if (nl === S.level) { say(a === 'up' ? '¡Ya estás en Tormenta, el nivel máximo!' : '¡Ya estás en Orbayu, lo más sencillo!'); return; }
    S.level = nl; sincronizar({ nivel: nl }); go('prefs');
    toast(`Nivel cambiado a ${LEVELS[nl].n}. Se aplicará en el próximo boletín.`);
    say(LEVELS[nl].say); setTimeout(() => S.step === 'prefs' && weather(nl), 450); setTimeout(() => weather(-1), 3600);
  }
  if (a === 'add') { startEdit('topics'); go('topics'); say('¿Qué tema añadimos?'); }
  if (a === 'unsub') unsubscribe();
  if (a === 'mas') pasarPagina();
  if (a === 'quiz') abrirPregunta();
  if (a === 'fechas') abrirFechas();
}
$('#toPrefs').addEventListener('click', () => { buzz(8); go('prefs'); say('Aquí mandas tú.'); });
$('#restart').addEventListener('click', () => restart());
function restart() {
  olvidarSesion();
  Object.assign(S, { email: '', q: '', spec: null, topics: [], cat: 'clinica', prof: 'med', level: 1, edit: null, subscribed: true, reason: null, page: { spec: 0, topic: 0 } });
  email.value = ''; q.value = ''; consent.checked = false; hint.textContent = HINT0; hint.classList.remove('err');
  $('#cells').innerHTML = '';
  go('email'); say('¡Hola de nuevo! ¿Te traigo novedades cada semana?');
}

/* ---------------- 6 · preferencias ---------------- */
function renderPrefs() {
  const k = S.topics.length;
  $('#sub-prefs').innerHTML = `Correo: <b>${esc(S.email)}</b>. Los cambios se aplicarán en el próximo boletín.`;
  $('#prefs').innerHTML = `
    <div class="prow"><div class="pl">Especialidad<small>50 % fijo</small></div>
      <div class="pv sp"><span class="pill s" title="${esc(S.spec)}">${ICON.lock}<span class="tt">${esc(S.spec)}</span></span><button type="button" class="link" id="chSpec">Cambiar</button></div></div>
    <div class="prow"><div class="pl">Nivel<small><span class="lvd">Grado de detalle</span><span class="lvn">${LEVELS[S.level].n}</span></small></div>
      <div class="pv"><div class="lvseg seg" role="radiogroup" aria-label="Nivel" id="lvseg"><span class="ind"></span>
        ${LEVELS.map((l, i) => `<button type="button" role="radio" aria-checked="${S.level === i}" aria-label="${l.n}" data-lv="${i}">${wx(i)}<span class="tx">${l.n}</span></button>`).join('')}</div></div></div>
    <div class="prow wide"><div class="pl">Temas<small>${k} de ${MAX}</small></div>
      <div class="pv tp"><span class="tsum">${k ? `${k} ${k === 1 ? 'tema' : 'temas'}: ${esc(S.topics.join(', '))}` : 'Ninguno: todo el contenido será de su especialidad'}</span>${S.topics.map(t => `<span class="tpill" title="${esc(t)}"><span class="tt">${esc(t)}</span><button type="button" aria-label="Quitar ${esc(t)}" data-rm="${esc(t)}">${ICON.x}</button></span>`).join('')}
        <button type="button" class="addt" id="edTopics">${ICON.plus}${k ? (k < MAX ? 'Añadir o cambiar' : 'Cambiar') : 'Añadir temas'}</button></div></div>
`;
  $('#chSpec').onclick = () => { startEdit('spec'); go('spec'); say('¿A qué especialidad te cambias?'); };
  $('#edTopics').onclick = () => { startEdit('topics'); go('topics'); say('Elige hasta 5 temas.'); };
  $$('#prefs [data-rm]').forEach(b => b.onclick = () => {
    const t = b.dataset.rm, i = S.topics.indexOf(t); S.topics.splice(i, 1); buzz(8); sincronizar({ temas: S.topics });
    renderPrefs(); computeFit('prefs'); layout();
    toast(`Se ha quitado «${t}»`, () => { S.topics.splice(i, 0, t); sincronizar({ temas: S.topics }); renderPrefs(); computeFit('prefs'); layout(); });
  });
  const lv = $('#lvseg');
  const moveLv = () => { const b = lv.querySelector('[aria-checked="true"]'), ind = lv.querySelector('.ind'); ind.style.left = '4px'; ind.style.width = b.offsetWidth + 'px'; ind.style.transform = `translateX(${b.offsetLeft - 4}px)`; };
  $$('button', lv).forEach(b => b.onclick = () => {
    const i = +b.dataset.lv; if (i === S.level) return;
    S.level = i; sincronizar({ nivel: i }); etiquetaVerBoletin(); $$('button', lv).forEach(x => x.setAttribute('aria-checked', String(x === b))); moveLv();
    $('#prefs .lvn').textContent = LEVELS[i].n;
    say(LEVELS[i].say); buzz(8); weather(i); clearTimeout(lv._t); lv._t = setTimeout(() => weather(-1), 3200);
  });
  requestAnimationFrame(moveLv);
  etiquetaVerBoletin();
}
$('#toPreview').addEventListener('click', () => {
  if (ONLINE.activo && boletinDesfasado()) { generarSiguiente(); return; }
  buzz(8); go('done'); say('Así queda tu próximo boletín.');
});
$('#unsub').addEventListener('click', () => unsubscribe());
function unsubscribe() { S.subscribed = false; S.reason = null; sincronizarEstado('baja'); buzz([30, 60, 30]); go('bye'); say('Vaya… te echaré de menos.'); setTimeout(() => rain(10), 400); }

/* ---------------- 7 · baja ---------------- */
function renderBye() {
  $('#sub-bye').innerHTML = `No recibirá más boletines en <b>${esc(S.email)}</b>.`;
  $('#thanks').textContent = '';
  $('#reasons').innerHTML = REASONS.map(r => `<button type="button" class="chip" role="radio" aria-checked="false">${r}</button>`).join('');
  $$('#reasons .chip').forEach(b => b.onclick = () => {
    S.reason = b.textContent; buzz(8); sincronizarEstado('motivo', { motivo: S.reason });
    $$('#reasons .chip').forEach(x => x.setAttribute('aria-checked', String(x === b)));
    $('#thanks').textContent = 'Gracias. Tendremos en cuenta su respuesta.'; happy();
  });
}
$('#undo').addEventListener('click', () => { S.subscribed = true; sincronizarEstado('alta'); buzz([10, 30, 10]); go('done'); setTimeout(() => { hop(true); happy(); say('¡Qué alegría! Sigues con nosotros.'); }, 380); });
$('#byeHome').addEventListener('click', () => restart());

/* ---------------- cartel con QR ---------------- */
function qrSvg(text) {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), m = 4, size = n + m * 2;
  const inF = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c) && !inF(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  const finder = (x, y) => `<rect x="${x + .5}" y="${y + .5}" width="6" height="6" rx=".4" fill="none" stroke="currentColor" stroke-width="1"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx=".2" fill="currentColor"/>`; // esquinas suaves: legible por todos los lectores probados
  return `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="Código QR"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="currentColor" shape-rendering="crispEdges"/>${finder(m, m)}${finder(m + n - 7, m)}${finder(m, m + n - 7)}</svg>`;
}
function posterHTML() {
  const url = $('#pUrl').value.trim(), svc = $('#pSvc').value.trim();
  const okUrl = /^https?:\/\/\S+\.\S+/.test(url);
  const cloud = mascot.querySelector('svg').outerHTML.replace(/id="[^"]*"/g, '').replace('url(#nbG)', '#1084FC');
  const where = svc ? (/^servicio/i.test(svc) ? `en el ${esc(svc)}` : `en ${esc(svc)}`) : '';
  return `<div class="a4">
    <svg class="pc" style="left:-30mm;top:-12mm;width:110mm" viewBox="22 21 515 445"><path fill="#CFE2FF" d="${$('#cloud').getAttribute('d')}"/></svg>
    <svg class="pc" style="right:-26mm;top:96mm;width:84mm;opacity:.55" viewBox="22 21 515 445"><path fill="#CFE2FF" d="${$('#cloud').getAttribute('d')}"/></svg>
    <div class="pm">${cloud}</div>
    <div class="pb">¡Llueven<br>novedades!</div>
    <div class="pk">Proyecto Nuberu · Piloto</div>
    <div class="pt">Al día,<br><span>sin tormentas.</span></div>
    <div class="ps">Cada lunes, unas 10 novedades de su especialidad y de los temas que elija, resumidas y con enlace a la fuente original.</div>
    <div class="pp"><span>Unas 10 noticias por semana</span><span>Al menos la mitad, de su especialidad</span><span class="o">Baja en un solo clic</span></div>
    <div class="qr">${okUrl ? qrSvg(url) : '<div class="ph">Introduzca la dirección web para generar el código QR</div>'}<b>Escanee el código para suscribirse</b><small>${okUrl ? esc(url.replace(/^https?:\/\//, '').replace(/\/$/, '')) : ''}</small></div>
    <div class="pf"><span><b>Proyecto Nuberu</b> · Piloto ${where}</span><span>${esc(CONFIG.hospital)}</span></div></div>`;
}
function renderPoster() {
  const stage = $('#posterStage'), wrap = $('#posterWrap'), { W, H } = vpSize();
  const narrow = W < 700 && H > W;
  wrap.style.flexDirection = narrow ? 'column' : 'row';
  const ctlW = narrow ? 0 : 300 + 22, ctlH = narrow ? $('#poster .ctl').offsetHeight + 16 : 0;
  const availW = Math.min(W - 32 - ctlW, 720), availH = H - 32 - ctlH;
  const A4W = 793.7, A4H = 1122.5, k = Math.max(0.12, Math.min(availW / A4W, availH / A4H));
  stage.style.width = A4W * k + 'px'; stage.style.height = A4H * k + 'px';
  stage.innerHTML = posterHTML();
  stage.firstElementChild.style.setProperty('--pk', k);
}
$('#openPoster').addEventListener('click', () => {
  if (!$('#pUrl').value && /^https?:/.test(location.protocol)) $('#pUrl').value = location.origin + location.pathname; // sin ?dia, ?noche ni otros parámetros
  openOverlay('poster'); renderPoster(); buzz(8);
});
['input', 'change'].forEach(ev => { $('#pUrl').addEventListener(ev, renderPoster); $('#pSvc').addEventListener(ev, renderPoster); });
$('#printPoster').addEventListener('click', () => {
  const pa = $('#printArea'); pa.innerHTML = posterHTML();
  setTimeout(() => { window.print(); }, 50);
});
addEventListener('afterprint', () => { $('#printArea').innerHTML = ''; });

/* ---------------- arranque y redimensionado ---------------- */
function relayout() {
  measureSafe(); applyVV();
  if (KIND[S.step] === 'compact') computeFit(S.step);
  layout();
  if (S.step === 'spec') renderSpecs();
  if (S.step === 'topics') renderTopics();
  if ($('#poster').classList.contains('on')) renderPoster();
}
let rz;
const schedule = () => { clearTimeout(rz); rz = setTimeout(relayout, 90); };
addEventListener('resize', schedule);
if (window.visualViewport) { visualViewport.addEventListener('resize', schedule); visualViewport.addEventListener('scroll', () => { applyVV(); }); }
addEventListener('orientationchange', () => setTimeout(relayout, 250));

async function intro() {
  measureSafe(); applyVV();
  const qs = new URLSearchParams(location.search), h = new Date().getHours();
  setTheme(qs.has('noche') ? true : qs.has('dia') ? false : (h >= 21 || h < 8));
  const enlace = await conectar();
  if (enlace) { entrarConEnlace(enlace); anim(squash, [{ transform: 'translateY(-40px) scale(.8,.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }); return; }
  P.email.inert = false;
  layout();
  anim(squash, [{ transform: 'translateY(-90px) scale(.55,.55)', opacity: 0 }, { transform: 'translateY(8px) scale(1.07,.93)', opacity: 1, offset: .62 },
    { transform: 'translateY(-6px) scale(.98,1.02)', offset: .82 }, { transform: 'translateY(0) scale(1,1)', opacity: 1 }], { duration: 1050, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
  setTimeout(() => P.email.classList.add('active'), reduce ? 0 : 420);
  setTimeout(() => { say(S.night ? 'Zzz… ¡Ah, hola! ¿Turno de noche? Te traigo novedades.' : bubbleText.textContent); blink(); placeBubble(); }, reduce ? 0 : 900);
  armIdle();
}
$$('.panel').forEach(p => { if (p !== P.email) p.inert = true; });
document.fonts.ready.then(intro);
