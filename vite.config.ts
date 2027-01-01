/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    proxy: {
      '/auth': 'http://localhost:8000',
      '/morning-notes': 'http://localhost:8000',
      '/pipeline': 'http://localhost:8000',
      '/me': 'http://localhost:8000',
      '/admin': 'http://localhost:8000',
      '/health': 'http://localhost:8000',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    coverage: {
      // The CI workflow runs plain `vitest run`; enabling coverage under CI
      // makes that run enforce the thresholds below and print the text
      // report in the CI log. Local runs stay fast unless --coverage (or
      // `npm run test:coverage`) is passed explicitly.
      enabled: process.env.CI === 'true',
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
      // Ratchet from the coverage measured on main (52da55b): statements
      // 94.37%, branches 86.25%, functions 94.33%, lines 96.57%. Thresholds
      // are the integer floor of that measurement; raise them as coverage
      // grows, never lower them to make a run pass.
      thresholds: {
        statements: 94,
        branches: 86,
        functions: 94,
        lines: 96,
      },
    },
  },
})