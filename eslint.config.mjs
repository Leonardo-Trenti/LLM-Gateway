// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import boundaries from 'eslint-plugin-boundaries';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**', 'db/migrations/**', 'infra/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports', disallowTypeAnnotations: false },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-extraneous-class': 'off',
    },
  },
  {
    // La regola delle dipendenze dell'architettura esagonale (ADR 0002):
    // le frecce puntano verso il dominio.
    files: ['src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'boundaries/include': ['src/**/*.ts'],
      'boundaries/elements': [
        { type: 'domain', pattern: 'src/modules/*/domain/**', mode: 'full' },
        { type: 'application', pattern: 'src/modules/*/application/**', mode: 'full' },
        { type: 'infrastructure', pattern: 'src/modules/*/infrastructure/**', mode: 'full' },
        { type: 'interface', pattern: 'src/modules/*/interface/**', mode: 'full' },
        { type: 'module', pattern: 'src/modules/*/*.ts', mode: 'full' },
        { type: 'shared-kernel', pattern: 'src/shared/kernel/**', mode: 'full' },
        { type: 'shared', pattern: 'src/shared/**', mode: 'full' },
        { type: 'entrypoint', pattern: 'src/*.ts', mode: 'full' },
      ],
    },
    rules: {
      'boundaries/element-types': [
        'error',
        {
          default: 'allow',
          rules: [
            {
              from: 'domain',
              disallow: [
                'application',
                'infrastructure',
                'interface',
                'module',
                'shared',
                'entrypoint',
              ],
            },
            {
              from: 'application',
              disallow: ['infrastructure', 'interface', 'module', 'shared', 'entrypoint'],
            },
            {
              from: 'shared-kernel',
              disallow: [
                'domain',
                'application',
                'infrastructure',
                'interface',
                'module',
                'shared',
                'entrypoint',
              ],
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.spec.ts', 'test/**/*.ts'],
    rules: {
      '@typescript-eslint/unbound-method': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    files: ['**/*.mjs', '**/*.js'],
    ...tseslint.configs.disableTypeChecked,
  },
  prettier,
);
