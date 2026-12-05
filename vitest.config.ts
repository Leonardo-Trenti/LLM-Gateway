import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC al posto di esbuild: serve per emitDecoratorMetadata, su cui si basa la DI di NestJS.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    globals: false,
    environment: 'node',
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    exclude: ['test/integration/**', 'test/e2e/**', 'node_modules/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'json-summary'],
      include: ['src/modules/*/domain/**', 'src/modules/*/application/**', 'src/shared/**'],
      exclude: ['**/*.spec.ts', '**/index.ts', '**/*.module.ts'],
      thresholds: {
        'src/modules/*/domain/**': { lines: 80, functions: 80, branches: 80, statements: 80 },
        'src/modules/*/application/**': { lines: 80, functions: 80, branches: 80, statements: 80 },
      },
    },
  },
});
