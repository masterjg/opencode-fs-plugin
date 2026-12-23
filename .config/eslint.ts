import { defineConfig, includeIgnoreFile } from 'eslint/config';
import { CORE_RULES } from './eslint/rules-core.js';
import { fileURLToPath } from 'node:url';
import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import { STYLISTIC_RULES } from './eslint/rules-stylistic.js';
import tseslint from 'typescript-eslint';
import { TYPESCRIPT_RULES } from './eslint/rules-typescript.js';

/**
 * ESLint configuration for the plugin.
 *
 * @public
 */
export default defineConfig([
  includeIgnoreFile(fileURLToPath(new URL('../.gitignore', import.meta.url)), { gitignoreResolution: true }),
  {
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
      reportUnusedInlineConfigs: 'error',
    },
  },
  {
    extends: [
      js.configs.all,
      tseslint.configs.all,
      stylistic.configs.all,
    ],
    files: [
      '.config/**/*.ts',
      'src/**/*.ts',
      'test/**/*.ts',
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: fileURLToPath(new URL('..', import.meta.url)),
      },
    },
    rules: Object.fromEntries([
      ...CORE_RULES,
      ...TYPESCRIPT_RULES,
      ...STYLISTIC_RULES,
    ]),
  },
  {
    files: ['test/**/*.ts'],
    rules: Object.fromEntries([
      ['id-length', 'off'],
      ['max-lines', 'off'],
      ['max-lines-per-function', 'off'],
    ]),
  },
]);
