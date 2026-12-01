import { defineConfig, devices } from '@playwright/test'

// Runs against the Docker stack (docker compose up --build -d --wait). Override with BASE_URL.
export default defineConfig({
  testDir: './tests',
  workers: 1, // tests share one database
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 5'] }, testMatch: /responsive\.spec\.ts/ },
  ],
})
