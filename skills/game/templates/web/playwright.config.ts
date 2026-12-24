import { defineConfig } from '@playwright/test';
import { args } from './tests/page.ts';

// PLAYREEL_BUILD=1 plays the production build instead of the dev server.
const build = !!process.env.PLAYREEL_BUILD;
const port = build ? 4174 : 5174;

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  outputDir: 'test-results',
  fullyParallel: true,
  // Without a graphics card, a 3D picture can take a second.
  timeout: 120_000,
  use: {
    baseURL: `http://localhost:${port}`,
    channel: 'chromium',
    launchOptions: { args },
    viewport: { width: 1280, height: 720 },
  },
  webServer: {
    command: build
      ? `npx vite build --mode playtest --outDir dist-playtest && npx vite preview --outDir dist-playtest --port ${port} --strictPort`
      : `npx vite --port ${port} --strictPort --bypass-lock`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
