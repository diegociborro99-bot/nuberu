// Pruebas de extremo a extremo: el mismo recorrido en 9 tamaños de pantalla, de día y de noche.
import { defineConfig } from '@playwright/test';

const movil = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

export default defineConfig({
  testDir: 'tests',
  testMatch: ['alta.spec.js', 'ponencia.spec.js'],   // la demo conectada tiene su propia configuración (playwright.conectado.config.js)
  timeout: 120_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'escritorio', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'portatil', use: { viewport: { width: 1280, height: 720 } } },
    { name: 'tableta', use: { viewport: { width: 820, height: 1180 }, hasTouch: true } },
    { name: 'movil', use: { viewport: { width: 390, height: 844 }, ...movil } },
    { name: 'iphone', use: { viewport: { width: 390, height: 700 }, ...movil } },   // iPhone en Safari, con la barra abajo
    { name: 'iphone-se', use: { viewport: { width: 375, height: 553 }, ...movil } }, // iPhone SE en Safari
    { name: 'movil-pequeno', use: { viewport: { width: 360, height: 640 }, ...movil } },
    { name: 'movil-horizontal', use: { viewport: { width: 844, height: 390 }, ...movil } },
    { name: 'movil-pequeno-horizontal', use: { viewport: { width: 667, height: 375 }, ...movil } },
    { name: 'movil-noche', use: { viewport: { width: 390, height: 844 }, ...movil, modo: 'noche' } },
    { name: 'escritorio-noche', use: { viewport: { width: 1440, height: 900 }, modo: 'noche' } },
  ],
});
