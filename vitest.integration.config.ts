import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Test contro servizi veri avviati con Testcontainers: richiedono Docker.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    environment: 'node',
    include: ['test/integration/**/*.spec.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
