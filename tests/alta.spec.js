// Recorrido completo de la interfaz de alta. En cada paso comprueba que no haya scroll,
// elementos fuera de pantalla o recortados, solapes con la nube o el bocadillo, ni objetivos
// táctiles demasiado pequeños; al final, que no haya errores en la consola.
import { test as base, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const test = base.extend({ modo: ['dia', { option: true }] });
const APP = pathToFileURL(path.resolve('dist/index.html')).href;
const { dominios } = JSON.parse(readFileSync('nuberu.config.json', 'utf8'));
const CORREO = `nombre.apellido@${dominios[0]}`; // ficticio

/** Devuelve la lista de problemas de maquetación del paso visible. */
function revisar(page, paso) {
  return page.evaluate(paso => {
    const out = [], W = innerWidth, H = innerHeight;
    const se = document.scrollingElement;
    if (se.scrollHeight > H + 1 || se.scrollWidth > W + 1) out.push(`${paso}: scroll de página ${se.scrollWidth}x${se.scrollHeight}`);
    const act = document.querySelector('.panel.active');
    if (!act) return [`${paso}: sin panel activo`];
    const alto = Math.max(0, ...[...act.children].filter(c => c.offsetParent === act).map(c => c.offsetTop + c.offsetHeight));
    if (alto > act.clientHeight + 2) out.push(`${paso}: el panel desborda (${alto} > ${act.clientHeight})`);
    const vis = el => { const cs = getComputedStyle(el); return !el.closest('[hidden]') && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const txt = el => `«${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 28)}»`;
    act.querySelectorAll('*').forEach(el => {
      if (!vis(el) || el.closest('svg') || el.closest('.phone')) return;
      const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return;
      if (r.bottom > H - 1 || r.top < -1 || r.left < -1 || r.right > W + 1) out.push(`${paso}: fuera de pantalla <${el.tagName.toLowerCase()} class="${el.className}"> ${txt(el)}`);
    });
    act.querySelectorAll('.gridvp').forEach(vp => {
      const R = vp.getBoundingClientRect();
      vp.querySelectorAll('.chip:not([hidden])').forEach(c => { if (c.getBoundingClientRect().bottom > R.bottom + 1) out.push(`${paso}: chip recortado ${txt(c)}`); });
    });
    const pie = document.querySelector('#foot').getBoundingClientRect();
    act.querySelectorAll('.btn,.link,.actions,.hint,.consent').forEach(el => {
      if (!vis(el)) return; const r = el.getBoundingClientRect();
      if (r.height && r.bottom > pie.top + 2) out.push(`${paso}: ${txt(el)} pisa el pie`);
    });
    const corta = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
    const bub = document.querySelector('#bubble'), br = bub.getBoundingClientRect();
    const bubOn = bub.classList.contains('on') && getComputedStyle(bub).visibility !== 'hidden';
    if (bubOn && (br.left < -1 || br.right > W + 1 || br.top < -1 || br.bottom > H + 1)) out.push(`${paso}: bocadillo fuera de pantalla`);
    const nube = document.querySelector('#cloud').getBoundingClientRect();
    const nubeVisible = getComputedStyle(document.querySelector('#mascot')).opacity !== '0';
    const modo = document.querySelector('#mode').getBoundingClientRect();
    act.querySelectorAll('h2,.field,.consent,.controls,.meter,.tabs,.levels,.prefs,.summary,.preview-box .phone,.reasons,.actions,.done-actions').forEach(el => {
      if (!vis(el)) return; const r = el.getBoundingClientRect(); if (!r.width) return;
      const quien = el.className || el.tagName;
      if (bubOn && corta(br, r)) out.push(`${paso}: el bocadillo solapa ${quien}`);
      if (nubeVisible && corta(nube, r)) out.push(`${paso}: la nube solapa ${quien}`);
      if (corta(modo, r)) out.push(`${paso}: el botón día/noche solapa ${quien}`);
    });
    if (bubOn && corta(br, modo)) out.push(`${paso}: el bocadillo solapa el botón día/noche`);
    act.querySelectorAll('button,.chip,input[type=email]').forEach(el => {
      if (!vis(el) || el.closest('.phone') || el.classList.contains('link')) return;
      const r = el.getBoundingClientRect();
      if (r.width && r.height < 30) out.push(`${paso}: objetivo táctil pequeño (${Math.round(r.height)} px) ${txt(el)}`);
    });
    return out;
  }, paso);
}

test('alta completa, sin scroll ni solapes', async ({ page, modo }) => {
  const errores = [];
  page.on('console', m => m.type() === 'error' && errores.push(m.text()));
  page.on('pageerror', e => errores.push(String(e)));
  const esperar = ms => page.waitForTimeout(ms);
  const sinProblemas = async paso => expect.soft(await revisar(page, paso), `maquetación: ${paso}`).toEqual([]);
  const enviar = () => page.click('#p-email button[type=submit]');

  await page.goto(`${APP}?${modo}`);
  await esperar(1500);
  await sinProblemas('correo');

  await test.step('validación del correo y consentimiento', async () => {
    await enviar(); await esperar(450);
    await expect(page.locator('#emailHint')).toHaveText('Introduzca su correo corporativo para continuar.');
    await page.fill('#email', 'usuario@gmail.com'); await enviar(); await esperar(450);
    await expect(page.locator('#emailHint')).toHaveText(`Utilice su correo corporativo (…@${dominios[0]}).`);
    await page.fill('#email', CORREO); await enviar(); await esperar(450);
    await expect(page.locator('#emailHint')).toHaveText('Debe aceptar la casilla de consentimiento para recibir el boletín.');
    await sinProblemas('correo con error');
    await page.click('#consentWrap .box'); await esperar(200);
    await enviar(); await esperar(1500);
    await expect(page.locator('#app')).toHaveAttribute('data-step', 'spec');
  });

  await test.step('especialidad', async () => {
    await sinProblemas('especialidad');
    await page.click('#seg button[data-prof=enf]'); await esperar(600); await sinProblemas('especialidad · enfermería');
    await page.click('#seg button[data-prof=otr]'); await esperar(600); await sinProblemas('especialidad · otras');
    await page.click('#seg button[data-prof=med]'); await esperar(500);
    await page.fill('#q', 'cardio'); await esperar(300);
    await expect(page.locator('#specGrid .chip:not([hidden])').first()).toContainText('Cardiología');
    await page.click('#specGrid .chip:not([hidden]) >> nth=0'); await esperar(1600);
  });

  await test.step('temas (máximo 5)', async () => {
    await sinProblemas('temas');
    const elegir = async n => {
      for (let i = 0; i < n; i++) {
        const c = await page.$('#topicGrid .chip.topic:not(.incl):not([hidden])[aria-pressed=false]');
        if (!c) break; await c.click(); await esperar(130);
      }
    };
    await elegir(3); await page.click('#tabs .tab:nth-child(3)'); await esperar(500); await elegir(3); await esperar(400);
    await expect(page.locator('#cells .cell.free.on')).toHaveCount(5);
    await sinProblemas('temas elegidos');
    await page.click('#toLevel'); await esperar(1400);
  });

  await test.step('nivel y suscripción', async () => {
    await sinProblemas('nivel');
    await page.click('.lvl[data-lv="2"]'); await esperar(900);
    await page.click('#subscribe'); await esperar(1900);
    await expect(page.locator('#app')).toHaveAttribute('data-step', 'done');
    await sinProblemas('suscripción confirmada');
  });

  await test.step('preferencias desde el boletín', async () => {
    await page.click('#screen [data-act=down]'); await esperar(1300);
    await sinProblemas('preferencias');
    await expect(page.locator('#lvseg [aria-checked=true] .tx')).toHaveText('Chaparrón');
    await page.click('#prefs [data-rm] >> nth=0'); await esperar(500);
    await expect(page.locator('#prefs .tpill')).toHaveCount(4);
    await page.click('#toastBtn'); await esperar(500);
    await expect(page.locator('#prefs .tpill')).toHaveCount(5);
    await page.click('#chSpec'); await esperar(1300); await sinProblemas('cambiar especialidad');
    await page.fill('#q', 'geriatr'); await esperar(300); await page.press('#q', 'Enter'); await esperar(1500);
    await expect(page.locator('#prefs .pill.s')).toHaveText('Geriatría');
    await page.click('#edTopics'); await esperar(1300); await sinProblemas('editar temas');
    await page.click('#tabs .tab:nth-child(5)'); await esperar(400);
    const c = await page.$('#topicGrid .chip.topic:not(.incl):not([hidden])'); if (c) await c.click(); await esperar(300);
    await page.click('#toLevel'); await esperar(1300);
    await page.click('#toPreview'); await esperar(1500); await sinProblemas('vista previa');
  });

  await test.step('cartel con QR', async () => {
    await page.click('#openPoster'); await esperar(600);
    await page.fill('#pUrl', 'https://nuberu.example.org'); await page.fill('#pSvc', 'Laboratorio'); await esperar(400);
    const trazado = await page.$eval('#posterStage .qr svg path', e => e.getAttribute('d').length);
    expect(trazado).toBeGreaterThan(1000);
    const cabe = await page.evaluate(() => {
      const r = document.querySelector('#posterStage').getBoundingClientRect(), c = document.querySelector('#poster .ctl').getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && c.top >= 0 && c.bottom <= innerHeight + 1 && c.right <= innerWidth + 1;
    });
    expect(cabe, 'el cartel y sus controles caben en pantalla').toBe(true);
    await page.keyboard.press('Escape'); await esperar(400);
  });

  await test.step('baja en un clic y anulación', async () => {
    await page.click('#screen [data-act=unsub]'); await esperar(1400);
    await sinProblemas('baja');
    await page.click('#reasons .chip >> nth=1'); await esperar(300);
    await expect(page.locator('#thanks')).toHaveText('Gracias. Tendremos en cuenta su respuesta.');
    await page.click('#undo'); await esperar(1400);
    await expect(page.locator('#app')).toHaveAttribute('data-step', 'done');
  });

  await test.step('protección de datos y tema', async () => {
    await page.click('#restart'); await esperar(1200);
    await page.click('#openPrivacy'); await esperar(500);
    const cabe = await page.evaluate(() => { const r = document.querySelector('#privacy .sheet').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; });
    expect(cabe, 'la hoja de protección de datos cabe en pantalla').toBe(true);
    await page.keyboard.press('Escape'); await esperar(300);
    await page.click('#mode'); await esperar(900);
    await sinProblemas('cambio de tema');
  });

  expect(errores, 'errores en la consola').toEqual([]);
});
