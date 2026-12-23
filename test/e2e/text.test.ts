import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
  type ToolCase,
} from '../cases.js';
import {
  magic0,
  magic1,
  magic2,
  magic3,
} from '../magic-numbers.js';
import { makeSandbox, type RunSpecResult } from '../helpers.js';
import { catTool } from '../../src/tools/cat.js';
import { cutTool } from '../../src/tools/cut.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { grepTool } from '../../src/tools/grep.js';
import { headTool } from '../../src/tools/head.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { sedTool } from '../../src/tools/sed.js';
import { sortTool } from '../../src/tools/sort.js';
import { tailTool } from '../../src/tools/tail.js';
import { teeTool } from '../../src/tools/tee.js';
import { trTool } from '../../src/tools/tr.js';
import { uniqTool } from '../../src/tools/uniq.js';
import { wcTool } from '../../src/tools/wc.js';

/** One titled group of cases, registered against its own fixture factory. */
interface Table {
  readonly cases: readonly ToolCase[];
  readonly setup: () => Promise<CaseContext>;
  readonly title: string;
}

/**
 * Builds a `before` hook that writes one fixture file.
 *
 * @param name - File name relative to the sandbox root.
 * @param content - File content.
 * @returns The hook that writes the file.
 */
const seedFile
  = (name: string, content: string): (context: DeepReadonly<CaseContext>) => Promise<void> =>
    async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
      await fs.writeFile(path.join(root, name), content);
    };

/**
 * Creates a sandbox preloaded with fixture files.
 *
 * @param contents - Fixture file names and their contents.
 * @returns The sandbox context.
 */
const sandboxWith = async (contents: Readonly<Record<string, string>>): Promise<CaseContext> => {
  const context: CaseContext = await makeSandbox();
  await Promise.all(
    Object.entries(contents).map(
      async ([name, content]: DeepReadonly<[string, string]>): Promise<void> => await seedFile(name, content)(context),
    ),
  );
  return context;
};

/**
 * Splits wc output into its numeric columns.
 *
 * @param result - Tool result.
 * @returns The whitespace-separated columns.
 */
const wcColumns = (result: DeepReadonly<RunSpecResult<never>>): string[] =>
  result.result.stdout.toString().trim()
    .split(/\s+/u);

/**
 * Asserts that stdout contains no blank line.
 *
 * @param result - Tool result.
 */
const noBlankLine = (result: DeepReadonly<RunSpecResult<never>>): void => {
  expect(result.result.stdout.toString()).not.toContain('\n\n');
};

/** Shared fixture body for the tail/head file cases. */
const digits = '1\n2\n3\n4\n5\n';

/** Fixture files used by the grep cases. */
const grepFixtures = { a: 'one\nError two\nthree\n', b: 'error\n' };

const tables: readonly Table[] = [
  {
    cases: [
      toolCase(
        'prints a plain file',
        catTool,
        { paths: ['a'] },
        { before: seedFile('a', 'one\n\nthree\n'), stdoutEquals: 'one\n\nthree\n' },
      ),
      toolCase(
        'numbers, squeezes blank lines and marks ends',
        catTool,
        {
          number: true,
          paths: ['a'],
          showEnds: true,
          squeezeBlank: true,
        },
        {
          before: seedFile('a', 'one\n\nthree\n'),
          check: noBlankLine,
          stdoutContains: '1  one$',
        },
      ),
      toolCase(
        'numbers non-blank stdin lines',
        catTool,
        { numberNonBlank: true },
        { stdin: 'a\n\nb', stdoutContains: '2  b' },
      ),
      toolCase(
        'squeezes blank stdin lines',
        catTool,
        { squeezeBlank: true },
        { stdin: 'a\n\n\nb\n', stdoutEquals: 'a\n\nb\n' },
      ),
      toolCase(
        'takes the first lines',
        headTool,
        { lines: magic2, paths: ['a'] },
        { before: seedFile('a', digits), stdoutEquals: '1\n2\n' },
      ),
      toolCase(
        'takes the first bytes',
        headTool,
        { bytes: magic3, paths: ['a'] },
        { before: seedFile('a', digits), stdoutEquals: '1\n2' },
      ),
      toolCase(
        'takes the last lines',
        tailTool,
        { lines: magic2, paths: ['a'] },
        { before: seedFile('a', digits), stdoutEquals: '4\n5\n' },
      ),
      toolCase(
        'counts from the start',
        tailTool,
        {
          fromStart: true,
          lines: magic3,
          paths: ['a'],
        },
        { before: seedFile('a', digits), stdoutEquals: '3\n4\n5\n' },
      ),
      toolCase(
        'takes the last bytes',
        tailTool,
        { bytes: magic2, paths: ['a'] },
        { before: seedFile('a', digits), stdoutEquals: '5\n' },
      ),
      toolCase(
        'marks several input files',
        headTool,
        {
          lines: magic1,
          paths: ['a', 'a'],
          verbose: true,
        },
        { before: seedFile('a', digits), stdoutContains: '==> a <==' },
      ),
      toolCase(
        'tails stdin',
        tailTool,
        { lines: magic2 },
        { stdin: '1\n2\n3', stdoutEquals: '2\n3' },
      ),
      toolCase(
        'ignores fromStart when reading a raw stream',
        tailTool,
        { fromStart: true, lines: magic2 },
        { stdin: '1\n2\n3', stdoutEquals: '2\n3' },
      ),
      toolCase(
        'reports the default counts',
        wcTool,
        { paths: ['a'] },
        { before: seedFile('a', 'one two\nthree\n'), stdoutContains: '2' },
      ),
      toolCase(
        'selects lines, chars and max line length',
        wcTool,
        {
          chars: true,
          lines: true,
          maxLineLength: true,
          paths: ['a'],
        },
        { before: seedFile('a', 'one two\nthree\n'), stdoutContains: 'a' },
      ),
      toolCase(
        'reports a total for repeated files',
        wcTool,
        { lines: true, paths: ['a', 'a'] },
        { before: seedFile('a', 'one two\nthree\n'), stdoutContains: 'total' },
      ),
      toolCase(
        'counts words from stdin',
        wcTool,
        { words: true },
        { stdin: 'a b', stdoutTrimEquals: '2' },
      ),
      toolCase(
        'treats empty stdin as zero',
        wcTool,
        {},
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(wcColumns(result)).toEqual([
              '0',
              '0',
              '0',
            ]);
          },
          stdin: '',
        },
      ),
      toolCase(
        'counts a blank stdin line',
        wcTool,
        {},
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(wcColumns(result)).toEqual([
              '1',
              '0',
              '3',
            ]);
          },
          stdin: '  \n',
        },
      ),
      toolCase(
        'writes content to every file and stdout',
        teeTool,
        { content: 'hello', paths: ['a', 'b'] },
        { file: { content: 'hello', path: 'a' }, stdoutEquals: 'hello' },
      ),
      toolCase(
        'appends content',
        teeTool,
        {
          append: true,
          content: '!',
          paths: ['a'],
        },
        { before: seedFile('a', 'hello'), file: { content: 'hello!', path: 'a' } },
      ),
      toolCase(
        'rejects an empty paths list',
        teeTool,
        { paths: [] },
        'invalid',
      ),
      toolCase(
        'sorts numerically and uniquely',
        sortTool,
        { numeric: true, unique: true },
        { stdin: '10 b\n2 a\n2 a\n', stdoutEquals: '2 a\n10 b\n' },
      ),
      toolCase(
        'reverses the order',
        sortTool,
        { reverse: true },
        { stdin: 'a\nb\n', stdoutEquals: 'b\na\n' },
      ),
      toolCase(
        'sorts by a case-insensitive field',
        sortTool,
        {
          field: magic2,
          ignoreCase: true,
          separator: ' ',
        },
        { stdin: 'x B\ny a\n', stdoutEquals: 'y a\nx B\n' },
      ),
      toolCase(
        'counts duplicate groups',
        uniqTool,
        { count: true },
        { stdin: 'a\na\nb\n', stdoutContains: '2 a' },
      ),
      toolCase(
        'keeps only repeated lines',
        uniqTool,
        { repeated: true },
        { stdin: 'a\na\nb\n', stdoutEquals: 'a\n' },
      ),
      toolCase(
        'keeps unique lines ignoring case',
        uniqTool,
        { ignoreCase: true, uniqueOnly: true },
        { stdin: 'a\nA\nb\n', stdoutEquals: 'b\n' },
      ),
      toolCase(
        'skips leading fields',
        uniqTool,
        { skipChars: magic0, skipFields: magic1 },
        { stdin: 'x a\ny a\n', stdoutEquals: 'x a\n' },
      ),
      toolCase(
        'cuts selected fields',
        cutTool,
        { delimiter: ':', fields: '1,3' },
        { stdin: 'a:b:c:d\n', stdoutEquals: 'a:c\n' },
      ),
      toolCase(
        'complements a field',
        cutTool,
        {
          complement: true,
          delimiter: ':',
          fields: '2',
        },
        { stdin: 'a:b:c\n', stdoutEquals: 'a:c\n' },
      ),
      toolCase(
        'cuts character ranges',
        cutTool,
        { characters: '1-2' },
        { stdin: 'abcd\n', stdoutEquals: 'ab\n' },
      ),
      toolCase(
        'cuts bytes',
        cutTool,
        { bytes: '2' },
        { stdin: 'abc\n', stdoutEquals: 'b\n' },
      ),
      toolCase(
        'keeps lines without a delimiter',
        cutTool,
        {
          delimiter: ':',
          fields: '1',
          onlyDelimited: true,
        },
        { stdin: 'plain\na:b\n', stdoutEquals: 'plain\na\n' },
      ),
      toolCase(
        'rejects a request with no selector',
        cutTool,
        {},
        { error: 'invalid', stdin: 'x' },
      ),
      toolCase(
        'translates a range',
        trTool,
        { set1: 'a-z', set2: 'A-Z' },
        { stdin: 'abc\n', stdoutEquals: 'ABC\n' },
      ),
      toolCase(
        'deletes a range',
        trTool,
        { delete: true, set1: '0-9' },
        { stdin: 'a1b2\n', stdoutEquals: 'ab\n' },
      ),
      toolCase(
        'squeezes repeats',
        trTool,
        { set1: 'a', squeeze: true },
        { stdin: 'aaab\n', stdoutEquals: 'ab\n' },
      ),
      toolCase(
        'deletes the complement of a range',
        trTool,
        {
          complement: true,
          delete: true,
          set1: 'a-z',
        },
        { stdin: 'a1b!\n', stdoutEquals: 'ab\n' },
      ),
      toolCase(
        'translates a character class',
        trTool,
        { set1: '[:digit:]', set2: 'x' },
        { stdin: 'a1b2\n', stdoutEquals: 'axbx\n' },
      ),
      toolCase(
        'rejects a dangling backslash',
        trTool,
        { set1: '\\' },
        { error: 'invalid', stdin: 'x' },
      ),
      toolCase(
        'substitutes every match in a stream',
        sedTool,
        { script: 's/foo/bar/g' },
        { stdin: 'foo foo\n', stdoutEquals: 'bar bar\n' },
      ),
      toolCase(
        'substitutes in place',
        sedTool,
        {
          inPlace: true,
          paths: ['a'],
          script: 's/foo/bar/',
        },
        { before: seedFile('a', 'foo\n'), file: { content: 'bar\n', path: 'a' } },
      ),
      toolCase(
        'chains script and expressions',
        sedTool,
        { expressions: ['s/b/c/'], script: 's/a/b/' },
        { stdin: 'a\n', stdoutEquals: 'c\n' },
      ),
      toolCase(
        'rejects an unsupported command',
        sedTool,
        { script: 'd' },
        { error: 'unsupported', stdin: 'x' },
      ),
      toolCase(
        'rejects in-place editing without paths',
        sedTool,
        { inPlace: true, script: 's/a/b/' },
        'invalid',
      ),
      toolCase(
        'accepts escaped delimiters',
        sedTool,
        { script: 's/a\\/b/c/' },
        { stdin: 'a/b\n', stdoutEquals: 'c\n' },
      ),
      toolCase(
        'keeps a missing trailing newline',
        sedTool,
        { script: 's/foo/bar/' },
        { stdin: 'foo', stdoutEquals: 'bar' },
      ),
      toolCase(
        'substitutes with extended regexp enabled',
        sedTool,
        { extendedRegexp: true, script: 's/foo/bar/' },
        { stdin: 'foo\n', stdoutEquals: 'bar\n' },
      ),
      toolCase(
        'rejects a malformed script',
        sedTool,
        { script: 's/ab' },
        { error: 'invalid', stdin: 'x' },
      ),
      toolCase(
        'rejects a trailing backslash',
        sedTool,
        { script: 's/a\\' },
        { error: 'invalid', stdin: 'x' },
      ),
      toolCase(
        'chains stages and writes the output file',
        pipeTool,
        {
          output: 'out',
          stages: [
            { args: { paths: ['log'] }, tool: 'cat' },
            { args: { invert: true, pattern: 'ERROR' }, tool: 'grep' },
            { args: { unique: true }, tool: 'sort' },
          ],
        },
        {
          before: seedFile('log', 'b\na\nb\nERROR\n'),
          file: { content: 'a\nb\n', path: 'out' },
          metadata: { output: 'out' },
          stdoutEquals: 'a\nb\n',
        },
      ),
      toolCase(
        'rejects an unknown tool',
        pipeTool,
        { stages: [{ tool: 'nope' }] },
        'unsupported',
      ),
      toolCase(
        'rejects a non-pipeable tool',
        pipeTool,
        { stages: [{ tool: 'cp' }] },
        'unsupported',
      ),
      toolCase(
        'rejects a stage without stdin',
        pipeTool,
        { stages: [{ args: { pattern: 'x' }, tool: 'grep' }] },
        'invalid',
      ),
    ],
    setup: makeSandbox,
    title: 'text, sort, sed and pipe tools',
  },
  {
    cases: [
      toolCase(
        'finds a literal match',
        grepTool,
        { paths: ['a'], pattern: 'Error' },
        { stdoutContains: 'Error two' },
      ),
      toolCase(
        'ignores case with line numbers',
        grepTool,
        {
          ignoreCase: true,
          lineNumbers: true,
          paths: ['a', 'b'],
          pattern: 'error',
        },
        { stdoutContains: 'a:2' },
      ),
      toolCase(
        'inverts the match',
        grepTool,
        {
          invert: true,
          paths: ['a'],
          pattern: 'Error',
        },
        { stdoutContains: 'one' },
      ),
      toolCase(
        'counts matches',
        grepTool,
        {
          count: true,
          ignoreCase: true,
          paths: ['a'],
          pattern: 'e',
        },
        { stdoutContains: '3' },
      ),
      toolCase(
        'lists files with matches',
        grepTool,
        {
          filesWithMatches: true,
          ignoreCase: true,
          paths: ['a', 'b'],
          pattern: 'error',
        },
        { stdoutContains: 'b' },
      ),
      toolCase(
        'lists files without matches',
        grepTool,
        {
          filesWithoutMatch: true,
          paths: ['a', 'b'],
          pattern: 'zzz',
        },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'prints only the match',
        grepTool,
        {
          onlyMatching: true,
          paths: ['a'],
          pattern: 'Error',
        },
        { stdoutContains: 'Error' },
      ),
      toolCase(
        'matches whole words',
        grepTool,
        {
          paths: ['a'],
          pattern: 'one',
          word: true,
        },
        { stdoutContains: 'one' },
      ),
      toolCase(
        'matches whole lines',
        grepTool,
        {
          line: true,
          paths: ['a'],
          pattern: 'one',
        },
        { stdoutContains: 'one' },
      ),
      toolCase(
        'matches a fixed string',
        grepTool,
        {
          fixed: true,
          paths: ['a'],
          pattern: 'Error t',
        },
        { stdoutContains: 'Error two' },
      ),
      toolCase(
        'includes context lines',
        grepTool,
        {
          context: magic1,
          paths: ['a'],
          pattern: 'Error',
        },
        { stdoutContains: 'one' },
      ),
      toolCase(
        'recurses through directories',
        grepTool,
        {
          ignoreCase: true,
          paths: ['.'],
          pattern: 'error',
          recursive: true,
        },
        { stdoutContains: 'b' },
      ),
      toolCase(
        'greps stdin',
        grepTool,
        { pattern: 'x' },
        { stdin: 'x\ny\n', stdoutEquals: 'x\n' },
      ),
      toolCase(
        'rejects an invalid pattern',
        grepTool,
        { paths: ['a'], pattern: '[' },
        'invalid',
      ),
    ],
    setup: async (): Promise<CaseContext> => await sandboxWith(grepFixtures),
    title: 'greps files and stdin with common flags',
  },
];

for (const table of tables) {
  defineToolCases(
    table.title,
    table.setup,
    table.cases,
  );
}
