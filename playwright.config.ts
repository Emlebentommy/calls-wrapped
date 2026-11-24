import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    trace: 'off',
  },
  projects: [
    // Web-App
    { name: 'mobile', testIgnore: /native\.spec/, use: { ...devices['Pixel 7'], baseURL: 'http://localhost:4173/' } },
    { name: 'desktop', testIgnore: /native\.spec/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, baseURL: 'http://localhost:4173/' } },
    // Oberfläche der Android-App mit simuliertem Anrufverlauf
    { name: 'android-ui', testMatch: /native\.spec/, use: { ...devices['Pixel 7'], baseURL: 'http://localhost:4174/' } },
  ],
  webServer: [
    { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173/', reuseExistingServer: !process.env.CI },
    { command: 'npx vite preview --mode native --port 4174 --strictPort', url: 'http://localhost:4174/', reuseExistingServer: !process.env.CI },
  ],
})
