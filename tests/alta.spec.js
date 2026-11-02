// Recorrido completo de la interfaz de alta. En cada paso comprueba que no haya scroll,
// elementos fuera de pantalla o recortados, solapes con la nube o el bocadillo, ni objetivos
// táctiles demasiado pequeños; al final, que no haya errores en la consola.
import { test as base, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { revisar } from './revisar.js';

const test = base.extend({ modo: ['dia', { option: true }] });
const APP = pathToFileURL(path.resolve('dist/index.html')).href;
const { dominios } = JSON.parse(readFileSync('nuberu.config.json', 'utf8'));
const CORREO = `nombre.apellido@${dominios[0]}`; // ficticio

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

  await test.step('portada en el móvil: nube contenida y conjunto centrado', async () => {
    const g = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      const nube = r('#cloud'), bub = r('#bubble'), hint = r('#emailHint'), pie = r('#foot');
      const arriba = Math.min(nube.top, getComputedStyle(document.querySelector('#bubble')).visibility === 'hidden' ? nube.top : bub.top);
      return { W: innerWidth, H: innerHeight, nube: nube.height, hueco: arriba - Math.abs(pie.top - hint.bottom) };
    });
    if (g.W < 560 && g.H > g.W) {
      expect(g.nube, 'la nube no domina la pantalla').toBeLessThanOrEqual(g.H * 0.3);
      expect(Math.abs(g.hueco), 'mismo hueco arriba y abajo').toBeLessThanOrEqual(g.H * 0.1);
    }
  });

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
    // las categorías, en azul claro (la abierta, en azul): no se confunden con los temas que se eligen
    const c = await page.evaluate(() => {
      const rgb = el => getComputedStyle(el).backgroundColor.match(/\d+/g).map(Number);
      return { cat: rgb(document.querySelector('#tabs .tab[aria-selected=false]')), abierta: rgb(document.querySelector('#tabs .tab[aria-selected=true]')),
        tema: rgb(document.querySelector('#topicGrid .chip.topic[aria-pressed=false]')) };
    });
    expect(c.cat, 'categoría ≠ tema').not.toEqual(c.tema);
    expect(c.cat[2] - c.cat[0], 'categoría azulada').toBeGreaterThanOrEqual(10);
    expect(c.abierta[2] - c.abierta[0], 'categoría abierta en azul').toBeGreaterThanOrEqual(120);
    // todas las categorías con su nombre a la vista (también en móviles pequeños, no solo el icono)
    const sinNombre = await page.$$eval('#tabs .tab', ts => ts.filter(t => !t.innerText.trim()).map(t => t.getAttribute('aria-label')));
    expect(sinNombre, 'pestañas sin nombre visible').toEqual([]);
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
    for (const [lv, nombre] of [['0', 'Orbayu'], ['1', 'Chaparrón'], ['2', 'Tormenta']]) await expect(page.locator(`#lvseg button[data-lv="${lv}"]`)).toHaveAccessibleName(nombre);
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
