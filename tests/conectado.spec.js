// Demo conectada: alta → boletín real en el móvil (de 3 en 3) → lectura y pregunta relámpago → enlaces del correo
// (más complejo, baja y anulación). El servidor corre en modo pruebas: fuentes de muestra e IA simulada.
import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { revisar } from './revisar.js';

const BUZON = path.join(process.env.NUBERU_E2E_DATOS, 'correos');
function ultimoCorreo(para) {
  const txt = readdirSync(BUZON).filter(f => f.endsWith('.txt')).sort().reverse().map(f => readFileSync(path.join(BUZON, f), 'utf8')).find(t => t.startsWith(`Para: ${para}`));
  if (!txt) throw new Error(`no hay correo para ${para}`);
  return txt;
}
// el HTML del último correo a esa persona (para los enlaces que solo van en el HTML, como el «¿Te ha servido?»)
function ultimoHtml(para) {
  const nombres = readdirSync(BUZON).filter(f => f.endsWith('.txt')).sort().reverse();
  const n = nombres.find(f => readFileSync(path.join(BUZON, f), 'utf8').startsWith(`Para: ${para}`));
  return readFileSync(path.join(BUZON, n.replace(/\.txt$/, '.html')), 'utf8');
}
const innerWidthDe = info => info.project.use.viewport.width;
const enlace = (txt, etiqueta) => txt.match(new RegExp(`${etiqueta}: (\\S+)`))[1];

test('demo conectada de principio a fin', async ({ page, request }, info) => {
  const correo = `e2e.${info.project.name}.${info.repeatEachIndex}.${Date.now()}@hospitaldejove.com`; // único: repetir la prueba no choca con un alta anterior
  const errores = [];
  // el código equivocado que la prueba escribe a propósito devuelve 400, y el navegador lo anota en la consola: no cuenta
  page.on('console', m => m.type() === 'error' && !(m.location().url || '').endsWith('/api/acceso/verificar') && errores.push(m.text()));
  page.on('pageerror', e => errores.push(String(e)));
  const esperar = ms => page.waitForTimeout(ms);
  // se mide con la pantalla ya quieta: durante la animación de entrada todo se ve un poco más pequeño
  const sinProblemas = async paso => {
    await page.waitForFunction(() => { const p = document.querySelector('.panel.active'); return !!p && p.getAnimations().every(a => a.playState !== 'running'); }, null, { timeout: 5000 });
    expect.soft(await revisar(page, paso), `maquetación: ${paso}`).toEqual([]);
  };

  await page.goto('/alta?dia'); await esperar(1500);
  await page.fill('#email', correo); await page.click('#consentWrap .box');
  await page.click('#p-email button[type=submit]'); await esperar(1300);
  await page.click('#seg button[data-prof=enf]'); await esperar(400);
  await page.fill('#q', 'laborat'); await page.press('#q', 'Enter'); await esperar(1500);
  for (let i = 0; i < 2; i++) { await page.click('#topicGrid .chip.topic:not(.incl):not([hidden])[aria-pressed=false] >> nth=0'); await esperar(150); }
  await page.click('#toLevel'); await esperar(1300);
  await page.click('#subscribe');
  await expect(page.locator('#app')).toHaveAttribute('data-step', 'done');

  await test.step('el boletín real aparece en la vista previa, con tantas noticias como quepan enteras', async () => {
    await expect(page.locator('#screen .news').first()).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => page.evaluate(() => { const l = document.querySelector('#screen .ml-list'); return [...l.querySelectorAll('.news')].every(n => n.offsetTop + n.offsetHeight <= l.clientHeight + 1); }), { message: 'noticias enteras, sin cortar' }).toBe(true);
    await expect(page.locator('#screen .news').first()).toContainText('Prueba:');
    await expect(page.locator('#screen .ml-hi')).toContainText('10 novedades', { useInnerText: false });
    // la estrella: ver el boletín cuenta como abrirlo esta semana
    await expect(page.locator('#screen .estrella')).toHaveText('1');
    await expect(page.locator('#screen .estrella svg')).toBeVisible();
    await expect(page.locator('#insignia')).toBeVisible();
    await esperar(800); await sinProblemas('boletín real');
    await expect(page.locator('#previewBox .cap')).toHaveText('Tu boletín de esta semana');
    // en el móvil, el boletín se lee a tamaño real (no un móvil en miniatura dentro del móvil)
    const letra = await page.evaluate(() => { const b = document.querySelector('#screen .news b'); return parseFloat(getComputedStyle(b).fontSize) * b.getBoundingClientRect().height / b.offsetHeight; });
    if (innerWidthDe(info) < 560 && info.project.use.viewport.height > innerWidthDe(info)) expect(letra, 'letra de los titulares en el móvil').toBeGreaterThanOrEqual(13);
    const geo = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      const tel = r('#phone'), cab = r('#doneHead'), cap = r('#previewBox .cap');
      return { hueco: tel.left - cab.right, rotulo: tel.top - cap.bottom };
    });
    if (innerWidthDe(info) >= 900) expect(geo.hueco, 'el móvil queda cerca del texto, sin un hueco enorme en medio').toBeLessThan(260);
    expect(geo.rotulo, 'el rótulo va justo encima del móvil').toBeLessThan(40);
    const primero = await page.locator('#screen .news b').first().textContent();
    await page.click('#screen [data-act=mas]'); await esperar(500);
    await expect(page.locator('#screen .ml-more')).toContainText(/de 10|Volver al principio/);
    expect(await page.locator('#screen .news b').first().textContent()).not.toBe(primero);
  });

  await test.step('fechas para ti: botón en el boletín, hoja con la lista y «Añadir al calendario»', async () => {
    await expect(page.locator('#screen .ml-cal')).toHaveAttribute('aria-label', /^Fechas para ti: \d+$/);
    await page.click('#screen .ml-cal'); await esperar(500);
    await expect(page.locator('#nota')).toHaveClass(/on/);
    expect(await page.locator('#nota .fechas li').count()).toBeGreaterThanOrEqual(2);
    await expect(page.locator('#nota .fechas li').first()).toContainText('Jornada de prueba');
    expect(await page.evaluate(() => { const r = document.querySelector('#notaSheet').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; }), 'la hoja cabe').toBe(true);
    const ics = await page.locator('#nota .fechas a[href$=".ics"]').first().getAttribute('href');
    const r = await request.get(ics);
    expect(r.headers()['content-type']).toMatch(/text\/calendar/);
    expect(await r.text()).toMatch(/BEGIN:VEVENT[\s\S]*SUMMARY:Jornada de prueba/);
    await page.keyboard.press('Escape'); await esperar(400);
  });

  await test.step('lectura de una noticia y pregunta relámpago', async () => {
    await page.click('#screen .news >> nth=0'); await esperar(500);
    await expect(page.locator('#nota')).toHaveClass(/on/);
    await expect(page.locator('#nota a.btn')).toHaveAttribute('href', /^https:\/\//);
    await expect(page.locator('#nota a.btn')).toHaveAttribute('rel', /noreferrer/);
    await page.click('#nota .vt[data-v="1"]');
    await expect(page.locator('#nota .vt[data-v="1"]')).toHaveClass(/on/);
    expect(await page.evaluate(() => { const r = document.querySelector('#notaSheet').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; }), 'la hoja cabe').toBe(true);
    await page.keyboard.press('Escape'); await esperar(400);
    await page.click('#screen [data-act=quiz]'); await esperar(500);
    await expect(page.locator('#nota .opc')).toHaveCount(3);
    await page.click('#nota .opc >> nth=0');
    await expect(page.locator('#nota .explica')).toBeVisible();
    await expect(page.locator('#nota .opc.ok')).toHaveCount(1);
    await page.keyboard.press('Escape'); await esperar(400);
  });

  await test.step('el botón «Administrador» del pie lleva al panel de gasto, que pide usuario y contraseña', async () => {
    const enlace = page.locator('#adminLink');
    await expect(enlace).toBeVisible();
    await sinProblemas('con el botón de administrador');
    const panel = await page.context().newPage();
    await panel.goto(new URL(await enlace.getAttribute('href'), page.url()).href);
    await expect(panel.locator('#entrar')).toBeVisible();
    await expect(panel.locator('#panel')).toBeHidden();
    await panel.fill('#usuario', 'admin'); await panel.fill('#contrasena', 'equivocada'); await panel.click('#entrar button');
    await expect(panel.locator('#error')).toContainText(/usuario o contraseña/i);
    await panel.fill('#contrasena', 'contrasena-de-prueba'); await panel.click('#entrar button');
    await expect(panel.locator('#panel .tarjetas').first()).toBeVisible();
    await expect(panel.locator('#panel')).toContainText('Últimos 30 días');
    await expect(panel.locator('#panel')).toContainText('¿Les ha servido?');
    await panel.selectOption('#vProf', 'enf'); await panel.selectOption('#vEsp', 'Enfermería Pediátrica');
    await panel.selectOption('#vTemas', ['Vacunas']); await panel.selectOption('#vNivel', '2');
    await panel.click('#vista button');
    await expect(panel.locator('#vMarco')).toBeVisible({ timeout: 30_000 });
    expect(await panel.locator('#vMarco').getAttribute('srcdoc')).toMatch(/Nuberu semanal[\s\S]*Enf\. Pediátrica/);
    await panel.fill('#eCorreo', correo); await panel.click('#enviar button');
    await expect(panel.locator('#eEstado')).toContainText(/confirm/i);
    expect(await panel.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sin desplazamiento lateral').toBe(true);
    await panel.click('#salir');
    await expect(panel.locator('#entrar')).toBeVisible();
    await panel.close();
  });

  await test.step('el cartel apunta a la dirección pública, sin ?dia ni ?noche', async () => {
    await page.click('#openPoster'); await esperar(600);
    await expect(page.locator('#pUrl')).toHaveValue(new URL('/alta', page.url()).href);
    await page.keyboard.press('Escape'); await esperar(400);
  });

  const llega = asunto => expect.poll(() => { try { return ultimoCorreo(correo).includes(`Asunto: ${asunto}`); } catch { return false; } }, { message: `correo «${asunto}»` }).toBe(true);
  let txt;
  await test.step('confirmación del correo: primero llega el enlace y, al confirmar, el boletín', async () => {
    await expect(page.locator('#sub-done')).toContainText(/confirme/i);
    await expect(page.locator('#t-done'), 'sin confirmar no se dice «confirmada»').toHaveText('¡Ya casi está!');
    await llega('Confirma tu correo');
    await page.goto(enlace(ultimoCorreo(correo), 'Confirmar')); await esperar(1500);
    await expect(page.locator('#app')).toHaveAttribute('data-step', 'done');
    await expect(page.locator('#toastText')).toContainText('confirmado');
    await expect(page.locator('#sub-done')).not.toContainText(/confirme/i);
    await expect(page.locator('#t-done')).toHaveText('Suscripción confirmada');
    await llega('Nuberu ·');
    txt = ultimoCorreo(correo);
    expect(txt, 'el boletín por correo trae las fechas').toContain('Fechas que vienen');
    const voto = ultimoHtml(correo).match(/href="([^"]*\/voto\?[^"]*?n=9&amp;v=-1)"/)[1].replace(/&amp;/g, '&');
    const bid = new URL(voto).searchParams.get('b'), tok = new URL(voto).searchParams.get('t');
    const votoDe = async () => (await (await request.get(`/api/boletines/${bid}?t=${tok}`)).json()).boletin.items[9].voto;
    expect(await (await request.get(voto)).text(), 'abrir el enlace (como un analizador) no vota').toContain('Confírmalo con un toque');
    expect(await votoDe()).toBeUndefined();
    await page.goto(voto);
    // ni ejecutar el JavaScript de la página vota (algunos analizadores lo hacen): hace falta tocar el botón
    await expect(page.locator('#botones button.elegido')).toHaveText('No');
    expect(page.url(), 'el token sale de la dirección').not.toContain('t=');
    await esperar(500);
    expect(await votoDe(), 'cargar la página no vota').toBeUndefined();
    await page.locator('#botones button[data-v="-1"]').click();
    await expect(page.locator('#titulo')).toHaveText('¡Gracias!');
    expect(await votoDe()).toBe(-1);
    expect(txt).toMatch(/Añadir al calendario: \S+\/api\/fechas\/[a-f0-9]{12}\.ics/);
  });
  const token = new URL(enlace(txt, 'Más complejo')).searchParams.get('t');
  const suscripcion = async () => (await (await request.get(`/api/suscripcion?t=${token}`)).json()).suscripcion;

  await test.step('«Más complejo» desde el correo: cambia el nivel y genera el próximo boletín', async () => {
    await page.goto(enlace(txt, 'Más complejo')); await esperar(1500);
    await expect(page.locator('#app')).toHaveAttribute('data-step', 'prefs');
    await expect(page.locator('#toastText')).toContainText('Tormenta');
    expect(page.url()).not.toContain('t=');
    expect((await suscripcion()).nivel).toBe(2);
    await sinProblemas('preferencias desde el correo');
    await expect(page.locator('#toPreview')).toHaveText('Ver el próximo boletín');
    await page.click('#toPreview');
    await expect(page.locator('#app')).toHaveAttribute('data-step', 'done');
    await expect(page.locator('#screen .ml-tags')).toContainText('Nivel: Tormenta', { timeout: 20_000 });
    const b = (await (await request.get(`/api/suscripcion?t=${token}`)).json()).boletin;
    expect(b.nivel).toBe(2);
    expect(b.items.some(i => i.nivel === 2 && !i.bajado), 'hay noticias en Tormenta').toBe(true);
    // la que no da para Tormenta va en Chaparrón, y la web lo dice en la noticia y al leerla
    const k = b.items.findIndex(i => i.bajado && !i.sinIA);
    expect(k, 'alguna noticia de las de muestra baja a Chaparrón').toBeGreaterThanOrEqual(0);
    const n = page.locator(`#screen .news[data-leer="${k}"]`);
    for (let i = 0; i < 10 && !(await n.isVisible()); i++) { await page.click('#screen .ml-more'); await esperar(300); }
    await expect(n.locator('.bajada')).toHaveText('Chaparrón');
    await n.click();
    await expect(page.locator('#notaSheet')).toContainText('la fuente no da para Tormenta');
    await page.locator('#notaSheet [data-close]').click();
  });

  await test.step('baja desde el correo: pide confirmarla con un clic (los escáneres de correo no dan de baja) y se puede anular', async () => {
    await page.goto(enlace(txt, 'Darte de baja')); await esperar(1500);
    await expect(page.locator('#app')).toHaveAttribute('data-step', 'prefs');
    await expect(page.locator('#bubbleText')).toContainText('baja');
    expect((await suscripcion()).activa, 'abrir el enlace no da de baja').toBe(true);
    await page.click('#unsub'); await esperar(1300);
    await expect(page.locator('#app')).toHaveAttribute('data-step', 'bye');
    await expect.poll(async () => (await suscripcion()).activa).toBe(false);
    await sinProblemas('baja desde el correo');
    await page.click('#undo'); await esperar(1200);
    await expect(page.locator('#app')).toHaveAttribute('data-step', 'done');
    await expect.poll(async () => (await suscripcion()).activa).toBe(true);
  });

  await test.step('volver a entrar con el mismo correo: llega un código y, al escribirlo, se entra en las preferencias', async () => {
    const antes = await suscripcion();
    await page.click('#restart'); await esperar(1300);
    await page.fill('#email', correo);
    await page.click('#p-email button[type=submit]'); await esperar(1300);
    await expect(page.locator('#app')).toHaveAttribute('data-step', 'code');
    await expect(page.locator('#sub-code')).toContainText(correo);
    await sinProblemas('código por correo');
    await expect.poll(() => { try { return ultimoCorreo(correo).includes('Asunto: Tu código para entrar en Nuberu'); } catch { return false; } }, { message: 'correo con el código' }).toBe(true);
    const codigo = ultimoCorreo(correo).match(/Tu código para entrar en Nuberu: (\d{6})/)[1];
    await page.fill('#codigo', codigo === '000000' ? '111111' : '000000'); await page.click('#p-code button[type=submit]');
    await expect(page.locator('#codeHint')).toContainText(/incorrecto/i);
    await page.fill('#codigo', codigo); await page.click('#p-code button[type=submit]');
    await expect(page.locator('#app')).toHaveAttribute('data-step', 'prefs');
    await esperar(800); await sinProblemas('preferencias tras el código');
    expect(await suscripcion(), 'volver a entrar no cambia nada').toEqual(antes);
  });

  expect(errores, 'errores en la consola').toEqual([]);
});

// Modo ensayo (?ensayo): la misma web de alta, pero sin tocar la API: ni se guarda ni se envía nada.
// La ponencia la enseña dentro de un móvil: el servidor tiene que dejar que su propia página la enmarque.
test('modo ensayo dentro de la ponencia: la web de alta real, sin llamar a la API', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'basta con un tamaño');
  const api = [];
  page.on('request', r => { if (new URL(r.url()).pathname.startsWith('/api/')) api.push(r.url()); });
  // la portada es la demo de la ponencia: sin pedir ningún correo
  await page.goto('/');
  await expect(page.locator('.cap.on')).toHaveAttribute('data-cap', '1');
  await page.goto('/ponencia#10');
  await expect(page.locator('#ensayoMarco')).toHaveAttribute('src', /\/alta\?ensayo&dia$/);
  await expect(page.locator('#qrUrl')).toHaveText(/\/alta$/);   // el QR del cierre, al alta real
  const alta = page.frameLocator('#ensayoMarco');
  await expect(alta.locator('#emailHint')).toContainText('Modo ensayo');
  await alta.locator('#email').fill('asistente@ejemplo.com');
  await alta.locator('#consentWrap .box').click();
  await alta.locator('#p-email button[type=submit]').click();
  await expect(alta.locator('#app')).toHaveAttribute('data-step', 'spec');
  expect(api, 'en ensayo no se llama a la API').toEqual([]);
});
