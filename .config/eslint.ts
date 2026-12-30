import { defineConfig, includeIgnoreFile } from 'eslint/config';
import { CORE_RULES } from './eslint/core-rules.js';
import { EXPORT_RULES } from './eslint/export-rules.js';
import { fileURLToPath } from 'node:url';
import { IMPORT_RULES } from './eslint/import-rules.js';
import js from '@eslint/js';
import jsdoc from 'eslint-plugin-jsdoc';
import { JSDOC_RULES } from './eslint/jsdoc-rules.js';
import { LOCAL_PLUGIN } from './eslint/local/local-plugin.js';
import { SPACING_RULES } from './eslint/spacing-rules.js';
import stylistic from '@stylistic/eslint-plugin';
import { STYLISTIC_RULES } from './eslint/stylistic-rules.js';
import tseslint from 'typescript-eslint';
import { TYPESCRIPT_RULES } from './eslint/typescript-rules.js';

const MEMBEROF_TAG = 'memberof!';

/**
 * ESLint configuration for the plugin. `@public`.
 */
const eslint = defineConfig([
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
      jsdoc.configs['flat/all-typescript-error'],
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
      ...EXPORT_RULES,
      ...IMPORT_RULES,
      ...JSDOC_RULES,
      ...SPACING_RULES,
      ...TYPESCRIPT_RULES,
      ...STYLISTIC_RULES,
    ]),
    settings: {
      jsdoc: {
        ignoreReplacesDocs: false,
        implementsReplacesDocs: false,
        overrideReplacesDocs: false,
        structuredTags: {
          yields: {
            type: false,
          },
        },
        tagNamePreference: {
          abstract: false,
          access: false,
          alias: false,
          alpha: false,
          async: false,
          augments: false,
          author: false,
          beta: false,
          borrows: false,
          callback: false,
          category: false,
          categoryDescription: false,
          class: false,
          classdesc: false,
          constant: false,
          constructs: false,
          copyright: false,
          decorator: false,
          default: false,
          defaultValue: false,
          description: false,
          disableGroups: false,
          document: false,
          enum: false,
          event: false,
          eventProperty: false,
          example: false,
          exception: false,
          expand: false,
          expandType: false,
          experimental: false,
          exports: false,
          external: false,
          file: false,
          fires: false,
          function: false,
          generator: false,
          global: false,
          group: false,
          groupDescription: false,
          hidden: false,
          hideCategories: false,
          hideconstructor: false,
          hideGroups: false,
          ignore: false,
          implements: false,
          import: false,
          inheritDoc: false,
          inheritdoc: false,
          inline: false,
          inlineType: false,
          inner: false,
          instance: false,
          interface: false,
          internal: false,
          jsx: false,
          kind: false,
          lends: false,
          license: false,
          listens: false,
          member: false,
          memberof: false,
          [MEMBEROF_TAG]: false,
          mergeModuleWith: false,
          mixes: false,
          mixin: false,
          modifies: false,
          module: false,
          name: false,
          namespace: false,
          overload: false,
          override: false,
          package: false,
          packageDocumentation: false,
          preventExpand: false,
          preventInline: false,
          primaryExport: false,
          private: false,
          privateRemarks: false,
          property: false,
          protected: false,
          public: false,
          readonly: false,
          rejects: false,
          requires: false,
          satisfies: false,
          sealed: false,
          showCategories: false,
          showGroups: false,
          since: false,
          sortStrategy: false,
          static: false,
          summary: false,
          template: false,
          this: false,
          throws: false,
          todo: false,
          tutorial: false,
          type: false,
          typedef: false,
          useDeclaredType: false,
          variation: false,
          version: false,
        },
      },
    },
  },
]);

export default eslint;
