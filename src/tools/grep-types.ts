import { ONE, ZERO } from '../core/numbers.js';
import { optionalStringArray, PATHS_ALIAS_PLAIN_FIELD } from '../core/schema-fields.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import type { Ctx } from '../core/types.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

export interface Target {
  full: string;
  requested: string;
}
export type SearchConfig = { after: number; before: number }
  & { maxCount: number | undefined };
export type SearchRun = { readonly count: number; readonly lastPrinted: number }
  & { readonly lines: readonly string[]; readonly matched: boolean };
export interface SearchResult {
  lines: string[];
  matched: boolean;
}
export interface SearchOutput {
  matchedAny: boolean;
  output: string[];
}
export type RowContext = { readonly config: SearchConfig; readonly input: Ro<Input> }
  & { readonly name: string; readonly regex: RegExp }
  & { readonly rows: readonly string[]; readonly showName: boolean };
export type TargetSearch = { readonly ctx: Ctx; readonly input: Ro<Input> }
  & { readonly isIncluded: (file: string) => boolean };
export type SearchSource = { readonly input: Ro<Input>; readonly regex: RegExp }
  & { readonly showName: boolean };

export const SUMMARY_FLAGS: readonly (keyof Input)[] = [
  'filesWithMatches',
  'filesWithoutMatch',
  'count',
];
export type Input = Static<typeof inputSchema>;
export const inputSchema = schemaObject(
  {
    after: schemaOptional(schemaInteger({ description: 'Lines after (`-A`).', minimum: ZERO })),
    before: schemaOptional(schemaInteger({ description: 'Lines before (`-B`).', minimum: ZERO })),
    context: schemaOptional(schemaInteger({ description: 'Lines of context (`-C`).', minimum: ZERO })),
    count: schemaOptional(schemaBoolean({ description: 'Print match counts (`-c`).' })),
    exclude: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Skip matching globs (`--exclude`).' }),
    ),
    extended: schemaOptional(schemaBoolean({ description: 'Extended regular expressions (`-E`).' })),
    filesWithMatches: schemaOptional(schemaBoolean({ description: 'Only print matching filenames (`-l`).' })),
    filesWithoutMatch: schemaOptional(
      schemaBoolean({ description: 'Only print non-matching filenames (`-L`).' }),
    ),
    fixed: schemaOptional(schemaBoolean({ description: 'Treat the pattern as literal text (`-F`).' })),
    ignoreCase: schemaOptional(schemaBoolean({ description: 'Case-insensitive search (`-i`).' })),
    include: schemaOptional(
      schemaArray(
        schemaString({ minLength: ONE }),
        { description: 'Only search matching globs (`--include`).' },
      ),
    ),
    invert: schemaOptional(schemaBoolean({ description: 'Select non-matching lines (`-v`).' })),
    limit: schemaOptional(schemaInteger({ description: 'Alias for `maxCount`.', minimum: ONE })),
    line: schemaOptional(schemaBoolean({ description: 'Match whole lines (`-x`).' })),
    lineNumbers: schemaOptional(schemaBoolean({ description: 'Print line numbers (`-n`).' })),
    maxCount: schemaOptional(schemaInteger({ description: 'Maximum matches per file (`-m`).', minimum: ONE })),
    noFilename: schemaOptional(schemaBoolean({ description: 'Never print filenames (`-h`).' })),
    noMessages: schemaOptional(schemaBoolean({ description: 'Suppress error messages (`-s`).' })),
    onlyMatching: schemaOptional(schemaBoolean({ description: 'Print only the matching parts (`-o`).' })),
    path: PATHS_ALIAS_PLAIN_FIELD,
    paths: optionalStringArray('Files or directories. Omit to read stdin.'),
    pattern: schemaString({ description: 'Search pattern.' }),
    recursive: schemaOptional(schemaBoolean({ description: 'Search directories recursively (`-r`).' })),
    withFilename: schemaOptional(schemaBoolean({ description: 'Prefix matches with filenames (`-H`).' })),
    word: schemaOptional(schemaBoolean({ description: 'Match whole words (`-w`).' })),
  },
  { additionalProperties: false },
);
