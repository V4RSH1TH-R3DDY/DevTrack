import { defineConfig, devices } from '@playwright/test';

const mongoUri = process.env.E2E_MONGODB_URI;
if (!mongoUri || !/\/devtrack_e2e(?:\?|$)/.test(mongoUri)) {
  throw new Error('Set E2E_MONGODB_URI to a test replica set URI using the devtrack_e2e database.');
}
const port = 4177;
const origin = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  use: { ...devices['Desktop Chrome'], baseURL: origin, trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run start',
    url: `${origin}/api/health`,
    env: {
      MONGODB_URI: mongoUri,
      JWT_SECRET: 'devtrack-browser-tests-only-not-a-production-secret',
      PORT: String(port),
      APP_ORIGIN: origin,
      NODE_ENV: 'test',
    },
  },
});
