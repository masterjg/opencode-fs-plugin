import {
  boolField,
  closedObject,
  intField,
  pathsField,
  textField,
} from '../core/text-tool.js';
import { ONE, ZERO } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { RunContext } from '../core/types.js';
import type { Static } from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';

export interface Target {
  full: string;
  requested: string;
}
export interface SearchConfig {
  after: number;
  before: number;
  maxCount: number | undefined;
}
export interface SearchRun {
  readonly count: number;
  readonly lastPrinted: number;
  readonly lines: readonly string[];
  readonly matched: boolean;
}
export interface SearchResult {
  lines: string[];
  matched: boolean;
}
export interface SearchOutput {
  matchedAny: boolean;
  output: string[];
}
export interface RowContext {
  readonly config: SearchConfig;
  readonly input: DeepReadonly<Input>;
  readonly name: string;
  readonly regex: RegExp;
  readonly rows: readonly string[];
  readonly showName: boolean;
}
export interface TargetSearch {
  readonly ctx: DeepReadonly<RunContext>;
  readonly input: DeepReadonly<Input>;
  readonly isIncluded: (file: string) => boolean;
}
export interface SearchSource {
  readonly input: DeepReadonly<Input>;
  readonly regex: RegExp;
  readonly showName: boolean;
}
export type Input = Static<typeof inputSchema>;
export const SUMMARY_FLAGS: readonly (keyof Input)[] = [
  'filesWithMatches',
  'filesWithoutMatch',
  'count',
];
const searchFields = {
  after: typebox.optional(typebox.integer({ description: 'Lines after (`-A`).', minimum: ZERO })),
  before: intField('Lines before (`-B`).', ZERO),
  context: intField('Lines of context (`-C`).', ZERO),
  count: boolField('Print match counts (`-c`).'),
  exclude: pathsField('Skip matching globs (`--exclude`).'),
  extended: boolField('Extended regular expressions (`-E`).'),
  filesWithMatches: boolField('Only print matching filenames (`-l`).'),
  filesWithoutMatch: boolField('Only print non-matching filenames (`-L`).'),
  fixed: boolField('Treat the pattern as literal text (`-F`).'),
  ignoreCase: boolField('Case-insensitive search (`-i`).'),
  include: pathsField('Only search matching globs (`--include`).'),
  invert: boolField('Select non-matching lines (`-v`).'),
  limit: typebox.optional(typebox.integer({ description: 'Alias for `maxCount`.', minimum: ONE })),
  line: boolField('Match whole lines (`-x`).'),
  lineNumbers: boolField('Print line numbers (`-n`).'),
  maxCount: intField('Maximum matches per file (`-m`).', ONE),
  noFilename: boolField('Never print filenames (`-h`).'),
  noMessages: boolField('Suppress error messages (`-s`).'),
  onlyMatching: boolField('Print only the matching parts (`-o`).'),
  path: textField('Alias for a single element of `paths`.'),
  paths: pathsField('Files or directories. Omit to read stdin.'),
  pattern: typebox.string({ description: 'Search pattern.' }),
  recursive: boolField('Search directories recursively (`-r`).'),
  withFilename: boolField('Prefix matches with filenames (`-H`).'),
  word: boolField('Match whole words (`-w`).'),
};
export const inputSchema = closedObject(searchFields);
