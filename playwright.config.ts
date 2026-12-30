import { defineConfig, devices } from '@playwright/test';

// Another copy of the project can be tested beside the usual server.
const port = process.env.E2E_PORT ?? '8081';
const url = `http://localhost:${port}`;

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: url },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm expo start --web --port ${port}`,
    url,
    reuseExistingServer: true,
    timeout: 180_000,
    env: { CI: '1' },
  },
});
