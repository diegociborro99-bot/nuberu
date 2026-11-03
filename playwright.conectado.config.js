// Pruebas de la demo conectada: el servidor de Nuberu en modo pruebas (fuentes de muestra e IA simulada, sin red ni claves).
import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// mismo directorio de datos para el proceso principal y los workers (las pruebas leen ahí los correos guardados)
process.env.NUBERU_E2E_DATOS ||= mkdtempSync(path.join(tmpdir(), 'nuberu-e2e-'));
const PUERTO = 5181, movil = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

export default defineConfig({
  testDir: 'tests',
  testMatch: 'conectado.spec.js',
  timeout: 120_000,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-conectado' }]] : [['list']],
  use: { baseURL: `http://127.0.0.1:${PUERTO}`, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: {
    command: 'node server/index.mjs', url: `http://127.0.0.1:${PUERTO}/salud`, reuseExistingServer: false, timeout: 60_000,
    env: { NUBERU_PRUEBAS: '1', PORT: String(PUERTO), HOST: '127.0.0.1', DATA_DIR: process.env.NUBERU_E2E_DATOS, LIMITE_BOLETINES_PERSONA: '50', LIMITE_ALTAS_IP: '100',
      NUBERU_ADMIN_USUARIO: 'admin', NUBERU_ADMIN_CONTRASENA: 'contrasena-de-prueba' },
  },
  projects: [
    { name: 'movil', use: { viewport: { width: 390, height: 844 }, ...movil } },
    { name: 'iphone', use: { viewport: { width: 390, height: 700 }, ...movil } },
    { name: 'movil-horizontal', use: { viewport: { width: 844, height: 390 }, ...movil } },
    { name: 'escritorio', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'proyector', use: { viewport: { width: 1920, height: 1080 } } },
  ],
});
