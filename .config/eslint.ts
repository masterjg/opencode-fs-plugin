import { defineConfig, includeIgnoreFile } from 'eslint/config';
import { CORE_RULES } from './eslint/core-rules.js';
import { EXPORT_RULES } from './eslint/export-rules.js';
import { fileURLToPath } from 'node:url';
import { IMPORT_RULES } from './eslint/import-rules.js';
import js from '@eslint/js';
import { LOCAL_PLUGIN } from './eslint/local/local-plugin.js';
import { SPACING_RULES } from './eslint/spacing-rules.js';
import stylistic from '@stylistic/eslint-plugin';
import { STYLISTIC_RULES } from './eslint/stylistic-rules.js';
import tseslint from 'typescript-eslint';
import { TYPESCRIPT_RULES } from './eslint/typescript-rules.js';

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
      '.config/**/*.ts',
      'src/**/*.ts',
      'test/support/**/*.ts',
    ],
    ignores: [
      '.config/eslint.ts',
      '.config/vitest.ts',
      'src/index.ts',
    ],
    plugins: { local: LOCAL_PLUGIN },
    rules: Object.fromEntries(EXPORT_RULES),
  },
]);
