import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Test di integrazione ed end-to-end contro servizi veri (Testcontainers): richiedono Docker.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    environment: 'node',
    include: ['test/integration/**/*.spec.ts', 'test/e2e/**/*.spec.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
