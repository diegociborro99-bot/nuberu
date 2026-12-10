// Demo de la ponencia (dist/ponencia.html): los 11 capítulos en todos los tamaños de pantalla, de día y de noche,
// sin scroll de página, sin elementos fuera de su capítulo ni solapes con la barra; y lo interactivo, funcionando.
import { test as base, expect } from '@playwright/test';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { construir } from '../scripts/build.mjs';

const test = base.extend({ modo: ['dia', { option: true }] });
const PONENCIA = pathToFileURL(path.resolve('dist/ponencia.html')).href;
const { ponencia, hospital } = JSON.parse(readFileSync('nuberu.config.json', 'utf8'));
const CAPITULOS = 11;

/** Problemas de maquetación del capítulo visible. En «escena» (proyector) todo cabe sin scroll; en «flujo» (móvil) el capítulo puede bajar, pero nunca de lado. */
function revisar(page, paso) {
  return page.evaluate(paso => {
    const out = [], W = innerWidth, H = innerHeight;
    const se = document.scrollingElement;
    if (se.scrollHeight > H + 1 || se.scrollWidth > W + 1) out.push(`${paso}: scroll de página ${se.scrollWidth}x${se.scrollHeight}`);
    const deck = document.querySelector('#deck'), modo = deck.dataset.modo, k = +deck.dataset.escala || 1;
    const cap = document.querySelector('.cap.on');
    if (!cap) return [`${paso}: sin capítulo activo`];
    if (cap.scrollWidth > cap.clientWidth + 1) out.push(`${paso}: el capítulo desborda de lado (${cap.scrollWidth} > ${cap.clientWidth})`);
    if (modo === 'escena' && cap.scrollHeight > cap.clientHeight + 1) out.push(`${paso}: el capítulo desborda (${cap.scrollHeight} > ${cap.clientHeight})`);
    const R = cap.getBoundingClientRect();
    const vis = el => { const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity !== 0; };
    const txt = el => `<${el.tagName.toLowerCase()} class="${el.getAttribute('class') || ''}"> «${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 30)}»`;
    cap.querySelectorAll('*').forEach(el => {
      if (el.closest('svg') || el.closest('[data-deco]') || !vis(el)) return;
      const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return;
      const zona = el.closest('.desliza'); if (zona && zona !== el) return;   // listas y móvil de ejemplo: con su propio scroll
      if (r.left < R.left - 1 || r.right > R.right + 1 || (modo === 'escena' && (r.top < R.top - 1 || r.bottom > R.bottom + 1))) out.push(`${paso}: fuera del capítulo ${txt(el)}`);
      if (r.left < -1 || r.right > W + 1) out.push(`${paso}: fuera de pantalla ${txt(el)}`);
      const propio = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (propio && parseFloat(getComputedStyle(el).fontSize) * k < 11.5) out.push(`${paso}: letra diminuta (${(parseFloat(getComputedStyle(el).fontSize) * k).toFixed(1)} px) ${txt(el)}`);
    });
    cap.querySelectorAll('button,input,[role=button]').forEach(el => {
      if (!vis(el) || el.closest('.movil-pantalla') || el.classList.contains('enlace')) return;   // el móvil imita un correo: sus botones son de muestra
      const r = el.getBoundingClientRect();
      if (r.width && r.height < 28) out.push(`${paso}: objetivo táctil pequeño (${Math.round(r.height)} px) ${txt(el)}`);
    });
    // la barra (guía, puntos y flechas) no se solapa con el capítulo ni el bocadillo con los controles
    const corta = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
    const barra = document.querySelector('#barra').getBoundingClientRect();
    if (modo === 'escena' && corta(barra, R)) out.push(`${paso}: la barra solapa el capítulo`);
    if (barra.bottom > H + 1 || barra.top < -1) out.push(`${paso}: barra fuera de pantalla`);
    const bur = document.querySelector('#bocadillo'), br = bur.getBoundingClientRect(), ctl = document.querySelector('#controles').getBoundingClientRect();
    if (vis(bur) && br.width) {
      if (corta(br, ctl)) out.push(`${paso}: el bocadillo solapa los controles`);
      if (br.left < -1 || br.right > W + 1 || br.top < -1 || br.bottom > H + 1) out.push(`${paso}: bocadillo fuera de pantalla`);
    }
    return out;
  }, paso);
}

const capActual = page => page.locator('#deck').getAttribute('data-actual');

test('recorrido de los 11 capítulos, sin desbordes ni errores', async ({ page, modo }) => {
  const errores = [];
  page.on('console', m => m.type() === 'error' && errores.push(m.text()));
  page.on('pageerror', e => errores.push(String(e)));
  const sinProblemas = async paso => expect.soft(await revisar(page, paso), `maquetación: ${paso}`).toEqual([]);

  await page.goto(`${PONENCIA}?${modo}`);
  await page.waitForTimeout(1300);
  await expect(page.locator('html')).toHaveAttribute('data-theme', modo === 'noche' ? 'night' : 'day');
  await expect(page.locator('.cap.on')).toHaveAttribute('data-cap', '1');
  await expect(page.locator('.cap.on')).toContainText(ponencia.evento);
  await expect(page.locator('.cap.on')).toContainText(ponencia.ponente);
  await sinProblemas('portada');

  for (let n = 2; n <= CAPITULOS; n++) {
    await page.click('#sig');
    await page.waitForTimeout(1300);   // la entrada escalonada del capítulo dura algo más de un segundo
    expect(await capActual(page)).toBe(String(n));
    await sinProblemas(`capítulo ${n}`);
    // lo que se despliega al tocar también tiene que caber
    if (n === 5) { await page.click('#simular'); await page.waitForTimeout(400); await sinProblemas('capítulo 5 · simulando'); }
    if (n === 6) { await page.click('#nivelesEj button[data-nivel="2"]'); await page.waitForTimeout(300); await sinProblemas('capítulo 6 · Tormenta'); }
    if (n === 9) { await page.click('.fase[data-fase="1"]'); await page.waitForTimeout(300); await sinProblemas('capítulo 9 · piloto'); }
  }
  await expect(page.locator('#sig')).toBeDisabled();
  await page.click('#ant'); await page.waitForTimeout(500);
  expect(await capActual(page)).toBe(String(CAPITULOS - 1));
  expect(errores, 'errores en la consola').toEqual([]);
});

test.describe('interacción', () => {
  test.skip(({ viewport }) => ![1440, 390].includes(viewport.width) || viewport.height === 700, 'solo en escritorio y móvil');

  test('teclado, mando de presentaciones y dirección de cada capítulo', async ({ page }) => {
    await page.goto(`${PONENCIA}#4`);
    await page.waitForTimeout(500);
    expect(await capActual(page)).toBe('4');
    await page.keyboard.press('End'); await page.waitForTimeout(300);
    expect(await capActual(page)).toBe('11');
    await expect(page).toHaveURL(/#11$/);
    await page.keyboard.press('0'); await page.waitForTimeout(300);
    expect(await capActual(page)).toBe('10');
    await page.keyboard.press('Home'); await page.waitForTimeout(300);
    expect(await capActual(page)).toBe('1');
    await page.keyboard.press('PageDown'); await page.waitForTimeout(300);
    expect(await capActual(page)).toBe('2');
    await page.keyboard.press('5'); await page.waitForTimeout(300);
    expect(await capActual(page)).toBe('5');
    await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(300);
    expect(await capActual(page)).toBe('4');
    // escribiendo en el buscador, las flechas y el espacio no pasan de capítulo
    await page.click('#simBuscar');
    await page.keyboard.type('lab ');
    await page.keyboard.press('ArrowRight');
    expect(await capActual(page)).toBe('4');
    // …pero el mando de presentaciones (Av Pág / Re Pág) manda siempre, aunque el foco esté en un control
    await page.keyboard.press('PageDown'); await page.waitForTimeout(300);
    expect(await capActual(page)).toBe('5');
    await page.keyboard.press('2'); await page.waitForTimeout(300);
    await page.click('#horas');
    await page.keyboard.press('PageDown'); await page.waitForTimeout(300);
    expect(await capActual(page)).toBe('3');
    await page.keyboard.press('8'); await page.waitForTimeout(300);
    await page.click('#participantes');
    await page.keyboard.press('PageUp'); await page.waitForTimeout(300);
    expect(await capActual(page)).toBe('7');
    // con el teclado dentro de un grupo de opciones, las flechas eligen la opción vecina (como manda ARIA), sin pasar de capítulo
    await page.keyboard.press('4'); await page.waitForTimeout(300);
    const nivel = page.locator('#simNiveles [aria-checked="true"]');
    const antes = +await nivel.getAttribute('data-nivel'), total = await page.locator('#simNiveles [role=radio]').count();
    await nivel.focus();
    await page.keyboard.press('ArrowRight');
    expect(await capActual(page)).toBe('4');
    await expect(nivel).toHaveAttribute('data-nivel', String((antes + 1) % total));
    await expect(nivel).toBeFocused();
    // con el ratón (el ponente pulsa una opción y sigue), las flechas siguen pasando de capítulo
    await page.click('#simNiveles [data-nivel="0"]');
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
    expect(await capActual(page)).toBe('5');
    await page.click('#puntos button[data-ir="9"]'); await page.waitForTimeout(300);
    expect(await capActual(page)).toBe('9');
  });

  test('deslizar de lado también en la escena, en una tableta o un portátil táctil', async ({ browser }) => {
    test.skip(test.info().project.name !== 'escritorio', 'con un tamaño basta');
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto(`${PONENCIA}#2`);
    await expect(page.locator('#deck')).toHaveAttribute('data-modo', 'escena');
    const r = await page.locator('#t2').boundingBox(), y = r.y + r.height / 2, x0 = 700, x1 = 300;
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
    for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 10, y }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.locator('#deck')).toHaveAttribute('data-actual', '3');
    await ctx.close();
  });

  test('el problema: contador de PubMed en directo y horas de lectura', async ({ page }) => {
    await page.clock.install();
    await page.goto(`${PONENCIA}#2`);
    await expect(page.locator('#contador')).toHaveText('0');
    await page.clock.fastForward(60_000);   // 1,7 millones al año ≈ 3 por minuto
    await expect(page.locator('#contador')).toHaveText('3');
    await page.clock.fastForward(19 * 60_000);
    await expect(page.locator('#contador')).toHaveText('64');
    await page.locator('#horas').fill('2');
    await expect(page.locator('#cobertura')).toContainText('1,4 %');
    await page.locator('#horas').fill('10');
    await expect(page.locator('#cobertura')).toContainText('6,9 %');
  });

  test('pruébelo: especialidad, regla del 50 %, como mucho 5 temas y nivel en el boletín', async ({ page }) => {
    await page.goto(`${PONENCIA}#4`);
    await page.waitForTimeout(500);
    const movil = page.locator('#simMovil');
    await page.click('#simProf button[data-prof="enf"]');
    await page.fill('#simBuscar', 'laboratorio');
    await page.click('#simEsp .chip:has-text("Laboratorio clínico")');
    await expect(movil).toContainText('10 novedades de Laboratorio clínico');
    await expect(page.locator('#simMedidor .celda.esp')).toHaveCount(10);
    for (let i = 0; i < 7; i++) await page.locator('#simTemas .chip[aria-pressed="false"]:not([disabled])').first().click();
    await expect(page.locator('#simTemas .chip[aria-pressed="true"]')).toHaveCount(5);
    await expect(page.locator('#simMedidor .celda.esp')).toHaveCount(5);
    await expect(page.locator('#simMedidor .celda.tem')).toHaveCount(5);
    await expect(movil).toContainText('5 de Laboratorio clínico y 5 de tus temas');
    await expect(movil.locator('.nota')).toHaveCount(10);
    // un tema que ya cubre la especialidad no se puede elegir
    await page.click('#simProf button[data-prof="med"]');
    await page.fill('#simBuscar', 'urgencias');
    await page.click('#simEsp .chip:has-text("Medicina de Urgencias y Emergencias")');
    await page.click('#simTabs .tab[data-cat="clinica"]');
    await expect(page.locator('#simTemas .chip:has-text("Urgencias")')).toBeDisabled();
    // nivel: desde los botones y desde el propio boletín
    await page.click('#simNiveles button[data-nivel="2"]');
    await expect(movil.locator('.nivel')).toHaveText('Nivel: Tormenta');
    await movil.locator('[data-act="down"]').click();
    await expect(movil.locator('.nivel')).toHaveText('Nivel: Chaparrón');
    await expect(page.locator('#simNiveles button[data-nivel="1"]')).toHaveAttribute('aria-checked', 'true');
  });

  test('el boletín: tres niveles de la misma noticia, Tormenta honesta y pregunta relámpago', async ({ page }) => {
    await page.goto(`${PONENCIA}#6`);
    await page.waitForTimeout(500);
    const palabras = async () => (await page.locator('#ejResumen').innerText()).trim().split(/\s+/).length;
    const vistos = new Set();
    for (const [n, max] of [[0, 45], [1, 80], [2, 130]]) {
      await page.click(`#nivelesEj button[data-nivel="${n}"]`);
      expect(await palabras(), `nivel ${n}: como mucho ${max} palabras`).toBeLessThanOrEqual(max);
      vistos.add(await page.locator('#ejResumen').innerText());
    }
    expect(vistos.size, 'cada nivel, su propio resumen').toBe(3);
    await expect(page.locator('.cap.on')).toContainText('PubMed 43141051');   // la noticia real del ejemplo, con su identificador
    await page.click('#honesta');
    await expect(page.locator('#ejAviso')).toHaveText('Esta, a nivel Chaparrón: la fuente no da para más.');
    await page.click('#quiz button[data-correcta]');
    await expect(page.locator('#quizExpl')).toContainText('¡Correcto!');
    // la anatomía del boletín lleva a cada parte del ejemplo dentro del móvil
    await page.click('#anatomia button[data-pieza="certeza"]');
    await expect(page.locator('#boletinMovil [data-pieza="certeza"]')).toHaveClass(/resalta/);
    await expect(page.locator('#boletinMovil [data-pieza="certeza"]')).toBeInViewport();
  });

  test('qué se espera: coste y horas de revisión según los participantes del piloto', async ({ page }) => {
    await page.goto(`${PONENCIA}#8`);
    await page.waitForTimeout(500);
    await page.locator('#participantes').fill('50');
    await expect(page.locator('#calcBoletines')).toHaveText('600');
    await expect(page.locator('#calcCoste')).toHaveText('24–36 €');
    await expect(page.locator('#calcPotente')).toHaveText('180–300 €');
    await expect(page.locator('#calcHoras')).toHaveText('3,3 h');
    await page.locator('#participantes').fill('100');
    await expect(page.locator('#calcBoletines')).toHaveText('1200');
    await expect(page.locator('#calcCoste')).toHaveText('48–72 €');
    await expect(page.locator('#calcHoras')).toHaveText('6,7 h');
  });

  test('el alta en modo ensayo: la web real dentro del móvil, sin guardar nada, y el mando sigue mandando', async ({ page }) => {
    const errores = [];
    page.on('pageerror', e => errores.push(String(e)));
    await page.goto(`${PONENCIA}#9`);
    await expect(page.locator('#ensayoMarco')).not.toHaveAttribute('src', /./);   // la web de alta no se carga hasta que hace falta
    await page.click('#sig');
    expect(await capActual(page)).toBe('10');
    await expect(page.locator('#ensayoMarco')).toHaveAttribute('src', /index\.html\?ensayo/);
    // en el móvil queda más abajo: como haría una persona, se baja hasta él (fuera de la vista, Chrome pausa sus animaciones)
    await page.locator('#ensayoMarco').scrollIntoViewIfNeeded();
    const alta = page.frameLocator('#ensayoMarco');
    await expect(alta.locator('#emailHint')).toContainText('Modo ensayo');
    // en ensayo vale cualquier correo: no se guarda ni se envía nada
    await alta.locator('#email').fill('asistente@ejemplo.com');
    await alta.locator('#consentWrap .box').click();
    await alta.locator('#p-email button[type=submit]').click();
    await expect(alta.locator('#app')).toHaveAttribute('data-step', 'spec');
    // el mando, con el foco en una especialidad: pasa de capítulo, y nada más (la lista no pasa de página a la vez)
    const primera = () => alta.locator('#specGrid .chip:not([hidden])').first();
    const especialidad = await primera().textContent();
    await primera().press('PageDown');
    await expect(page.locator('#deck')).toHaveAttribute('data-actual', '11');
    await expect(primera()).toHaveText(especialidad);
    await page.click('#ant');
    await expect(page.locator('#deck')).toHaveAttribute('data-actual', '10');
    // cambiar a modo noche no borra lo que lleva hecho el voluntario: la web de alta cambia de tema sin recargarse
    await page.click('#modo');
    await expect(alta.locator('html')).toHaveAttribute('data-theme', 'night');
    await expect(alta.locator('#app')).toHaveAttribute('data-step', 'spec');
    await page.locator('#ensayoMarco').scrollIntoViewIfNeeded();   // al volver al capítulo, empieza arriba
    await alta.locator('#seg button[data-prof=enf]').click();
    await alta.locator('#q').fill('laborat'); await alta.locator('#q').press('Enter');
    await expect(alta.locator('#app')).toHaveAttribute('data-step', 'topics');
    await alta.locator('#toLevel').click();
    await expect(alta.locator('#app')).toHaveAttribute('data-step', 'level');
    await alta.locator('#subscribe').click();
    await expect(alta.locator('#app')).toHaveAttribute('data-step', 'done');
    await expect(alta.locator('#t-done')).toHaveText('¡Así de fácil!');
    await expect(alta.locator('#sub-done')).toContainText('no se ha guardado nada');
    // con el foco dentro de la web de alta, el mando de presentaciones (Av Pág / Re Pág) sigue pasando de capítulo
    await alta.locator('body').press('PageUp');
    await expect(page.locator('#deck')).toHaveAttribute('data-actual', '9');
    await page.click('#sig');
    // «Empezar de nuevo» vuelve al primer paso, para el siguiente voluntario
    await page.click('#ensayoReiniciar');
    await expect(alta.locator('#app')).toHaveAttribute('data-step', 'email');
    expect(errores).toEqual([]);
  });

  test('QR del ensayo y QR del cierre a la web de alta (con ?url= sin conexión), y el hospital', async ({ page }) => {
    await page.goto(`${PONENCIA}#10`);
    await expect(page.locator('#qrEnsayo svg')).toHaveCount(0);
    await expect(page.locator('#qrEnsayoUrl')).toContainText('dirección web');
    await page.goto(`${PONENCIA}?url=https://nuberu.ejemplo.org/#10`);
    await expect(page.locator('#qrEnsayo svg')).toHaveCount(1);
    await expect(page.locator('#qrEnsayoUrl')).toHaveText('nuberu.ejemplo.org/?ensayo');
    // con un #fragmento en la dirección, ?ensayo va antes que él: detrás, el QR del ensayo abriría el alta de verdad
    await page.goto(`${PONENCIA}?url=https://nuberu.ejemplo.org/%23alta#10`);
    await expect(page.locator('#qrEnsayoUrl')).toHaveText('nuberu.ejemplo.org/?ensayo#alta');
    // una dirección que no se puede leer no da QR (ni rompe la página)
    const errores = [];
    page.on('pageerror', e => errores.push(String(e)));
    await page.goto(`${PONENCIA}?url=https://[nuberu.ejemplo.org#10`);
    await expect(page.locator('#qrEnsayo svg')).toHaveCount(0);
    await expect(page.locator('#qrEnsayoUrl')).toContainText('dirección web');
    expect(errores).toEqual([]);
    await page.goto(`${PONENCIA}#11`);
    await expect(page.locator('#qr svg')).toHaveCount(0);
    await expect(page.locator('#qrUrl')).toContainText('dirección web');
    await page.goto(`${PONENCIA}?url=https://nuberu.ejemplo.org/#11`);
    await expect(page.locator('#qr svg')).toHaveCount(1);
    await expect(page.locator('#qrUrl')).toHaveText('nuberu.ejemplo.org');
    await expect(page.locator('.cap.on')).toContainText(hospital);
  });
});

test('publicada en GitHub Pages: la demo es la portada y la web de alta, alta.html', async ({ page }) => {
  test.skip(test.info().project.name !== 'escritorio', 'con un tamaño basta');
  const dir = mkdtempSync(path.join(tmpdir(), 'nuberu-pages-'));
  await construir({ silencioso: true, pages: true, salida: dir });
  // como GitHub Pages: la web en una carpeta (/nuberu/), y la carpeta sirve su index.html
  const servidor = http.createServer((req, res) => {
    const archivo = new URL(req.url, 'http://x').pathname.replace(/^\/nuberu\//, '') || 'index.html';
    if (!/^[\w-]+\.html$/.test(archivo) || !existsSync(path.join(dir, archivo))) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(readFileSync(path.join(dir, archivo)));
  }).listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  const sitio = `127.0.0.1:${servidor.address().port}/nuberu/`, base = `http://${sitio}`;
  try {
    // la dirección principal abre la demo, sin pedir ningún correo
    await page.goto(base);
    await expect(page.locator('.cap.on')).toHaveAttribute('data-cap', '1');
    await expect(page.locator('#p-email')).toHaveCount(0);
    // el móvil del alta y los QR van a alta.html (no a la portada, que ahora es la propia demo)
    await page.goto(`${base}#10`);
    await expect(page.locator('#ensayoMarco')).toHaveAttribute('src', `${base}alta.html?ensayo&dia`);
    await expect(page.frameLocator('#ensayoMarco').locator('#emailHint')).toContainText('Modo ensayo');
    await expect(page.locator('#qrEnsayoUrl')).toHaveText(`${sitio}alta.html?ensayo`);
    await page.goto(`${base}ponencia.html#11`);   // la dirección antigua de la demo sigue funcionando
    await expect(page.locator('#qrUrl')).toHaveText(`${sitio}alta.html`);
    // abierta con doble clic, el móvil usa el alta.html de al lado
    await page.goto(`${pathToFileURL(path.join(dir, 'index.html')).href}#10`);
    await expect(page.locator('#ensayoMarco')).toHaveAttribute('src', 'alta.html?ensayo&dia');
  } finally { servidor.close(); rmSync(dir, { recursive: true, force: true }); }
});
