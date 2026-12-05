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
      'import/resolver': { typescript: { alwaysTryTypes: true } },
      'boundaries/elements': [
        { type: 'domain', pattern: 'src/modules/*/domain/**', partialMatch: false },
        { type: 'application', pattern: 'src/modules/*/application/**', partialMatch: false },
        { type: 'infrastructure', pattern: 'src/modules/*/infrastructure/**', partialMatch: false },
        { type: 'interface', pattern: 'src/modules/*/interface/**', partialMatch: false },
        { type: 'shared-kernel', pattern: 'src/shared/kernel/**', partialMatch: false },
        { type: 'shared', pattern: 'src/shared/**', partialMatch: false },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'allow',
          policies: [
            {
              from: { element: { type: 'domain' } },
              disallow: {
                to: {
                  element: {
                    types: [
                      'application',
                      'infrastructure',
                      'interface',
                      'module',
                      'shared',
                      'entrypoint',
                    ],
                  },
                },
              },
              message: 'Il dominio non dipende da nulla (ADR 0002)',
            },
            {
              from: { element: { type: 'application' } },
              disallow: {
                to: {
                  element: {
                    types: ['infrastructure', 'interface', 'shared'],
                  },
                },
              },
              message: "L'application dipende solo dal dominio (ADR 0002)",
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
    files: ['**/*.mjs', '*.config.js'],
    ...tseslint.configs.disableTypeChecked,
  },
  prettier,
);
