// Tests de bout en bout (parcours réels dans le navigateur), voir AGENTS.md §2 bis et §7.
// Formats testés : Android 360×800, iPhone 390×844 (WebKit, moteur de Safari), PC 1440×900.
// PW_CHANNEL=chrome ou msedge : utiliser le navigateur déjà installé au lieu du Chromium de Playwright.
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT || 3093);
const channel = process.env.PW_CHANNEL || undefined;

const mobile = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1, // une seule base partagée par tous les tests
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'android', use: { browserName: 'chromium', channel, viewport: { width: 360, height: 800 }, ...mobile } },
    { name: 'iphone', use: { browserName: 'webkit', viewport: { width: 390, height: 844 }, ...mobile } },
    { name: 'pc', use: { browserName: 'chromium', channel, viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'node e2e/server.js',
    url: `http://localhost:${PORT}/api/health`,
    env: { PORT: String(PORT) },
    reuseExistingServer: false,
    timeout: 30000,
  },
});
