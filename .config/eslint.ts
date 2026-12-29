import { defineConfig, includeIgnoreFile } from 'eslint/config';
import { CORE_RULES } from './eslint/rules-core.js';
import { EXPORT_RULES } from './eslint/rules-exports.js';
import { fileURLToPath } from 'node:url';
import { IMPORT_RULES } from './eslint/rules-imports.js';
import js from '@eslint/js';
import { LOCAL_PLUGIN } from './eslint/local/local-plugin.js';
import { SPACING_RULES } from './eslint/rules-spacing.js';
import stylistic from '@stylistic/eslint-plugin';
import { STYLISTIC_RULES } from './eslint/rules-stylistic.js';
import tseslint from 'typescript-eslint';
import { TYPESCRIPT_RULES } from './eslint/rules-typescript.js';

/** ESLint configuration for the plugin. @public */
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
    plugins: { local: LOCAL_PLUGIN },
    rules: Object.fromEntries([
      ...CORE_RULES,
      ...IMPORT_RULES,
      ...SPACING_RULES,
      ...TYPESCRIPT_RULES,
      ...STYLISTIC_RULES,
    ]),
  },
  {
    files: [
      '.config/eslint/local/**/*.ts',
      'src/**/*.ts',
      'test/support/**/*.ts',
    ],
    ignores: ['src/index.ts'],
    plugins: { local: LOCAL_PLUGIN },
    rules: Object.fromEntries(EXPORT_RULES),
  },
]);
