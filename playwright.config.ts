import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  testDir: './tests/browser',
  use: {
    baseURL: 'http://127.0.0.1:4183',
    channel: process.env.ATLAS_CHROME_CHANNEL || undefined,
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'npm run dev -- --port 4183',
    url: 'http://127.0.0.1:4183',
    timeout: 15_000,
    env: {
      MINERALIA_CATALOG_PATH: fileURLToPath(new URL('./tests/fixtures/catalog.json', import.meta.url)),
      MINERALIA_SITE_URL: '',
    },
  },
});
