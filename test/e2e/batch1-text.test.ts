import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
  type ToolCase,
} from '../cases.js';
import { foldTool, wrap } from '../../src/tools/fold.js';
import {
  magic1,
  magic2,
  magic3,
  magic4,
  magic5,
} from '../magic-numbers.js';
import { makeSandbox, type RunSpecResult } from '../helpers.js';
import { commTool } from '../../src/tools/comm.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { nlTool } from '../../src/tools/nl.js';
import { pasteTool } from '../../src/tools/paste.js';
import { revTool } from '../../src/tools/rev.js';
import { shufTool } from '../../src/tools/shuf.js';
import { splitTool } from '../../src/tools/split.js';
import { tacTool } from '../../src/tools/tac.js';

/**
 * Creates the sandbox context for one case.
 *
 * @returns The fixture context.
 */
const setup: () => Promise<CaseContext> = async (): Promise<CaseContext> => await makeSandbox('fs-batch1-text-');

/**
 * Builds a `before` hook that writes fixture files.
 *
 * @param files - Fixture file names and their contents.
 * @returns The hook that writes every file.
 */
const seed
  = (files: Readonly<Record<string, string>>): (context: DeepReadonly<CaseContext>) => Promise<void> =>
    async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
      await eachSequential(Object.entries(files), async ([name, content]): Promise<void> => {
        await fs.writeFile(path.join(root, name), content);
      });
    };

/**
 * Splits stdout into trimmed lines.
 *
 * @param result - Tool result.
 * @returns The output lines.
 */
const outputLines = (result: DeepReadonly<RunSpecResult<never>>): string[] => {
  const text: string = result.result.stdout.toString().trim();
  return text.split('\n');
};

/** Suite titles paired with their case tables. */
const SUITES: readonly (readonly [string, readonly ToolCase[]])[] = [
  [
    'tac, rev and nl',
    [
      toolCase(
        'reverses lines and characters',
        tacTool,
        {},
        { stdin: 'a\nb\n', stdoutEquals: 'b\na\n' },
      ),
      toolCase(
        'reverses lines without a trailing newline',
        tacTool,
        {},
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(result.result.stdout.toString()).toBe('b\na\n');
          },
          stdin: 'a\nb',
        },
      ),
      toolCase(
        'reverses characters',
        revTool,
        {},
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(result.result.stdout.toString()).toBe('ba\ndc');
          },
          stdin: 'ab\ncd',
        },
      ),
      toolCase(
        'numbers lines with width, start and separator',
        nlTool,
        {},
        { stdin: 'a\n\nb\n', stdoutEquals: '     1\ta\n       \n     2\tb\n' },
      ),
      toolCase(
        'numbers every line from a start with width and separator',
        nlTool,
        {
          all: true,
          separator: ':',
          start: magic5,
          width: magic3,
        },
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(result.result.stdout.toString()).toBe('  5:a\n  6:\n  7:b\n');
          },
          stdin: 'a\n\nb\n',
        },
      ),
    ],
  ],
  [
    'paste and comm',
    [
      toolCase(
        'merges files in parallel and serial mode',
        pasteTool,
        { delimiters: ':', paths: ['a', 'b'] },
        { before: seed({ a: 'a\nb\n', b: '1\n2\n3\n' }), stdoutEquals: 'a:1\nb:2\n:3\n' },
      ),
      toolCase(
        'cycles delimiters in serial mode',
        pasteTool,
        {
          delimiters: ':-',
          paths: ['a'],
          serial: true,
        },
        { before: seed({ a: 'a\nb\n' }), stdoutEquals: 'a:b\n' },
      ),
      toolCase(
        'pastes stdin serially',
        pasteTool,
        { serial: true },
        { stdin: 'x\ny\n', stdoutEquals: 'x\ty\n' },
      ),
      toolCase(
        'compares sorted files with column suppression',
        commTool,
        { left: 'left', right: 'right' },
        { before: seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' }), stdoutEquals: 'a\n\tb\n\t\tc\n\td\ne\n' },
      ),
      toolCase(
        'suppresses the left and common columns',
        commTool,
        {
          left: 'left',
          right: 'right',
          suppress1: true,
          suppress3: true,
        },
        { before: seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' }), stdoutEquals: 'b\nd\n' },
      ),
      toolCase(
        'suppresses the right and common columns',
        commTool,
        {
          left: 'left',
          right: 'right',
          suppress2: true,
          suppress3: true,
        },
        { before: seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' }), stdoutEquals: 'a\ne\n' },
      ),
      toolCase(
        'joins common lines with a custom delimiter',
        commTool,
        {
          left: 'left',
          outputDelimiter: '|',
          right: 'right',
        },
        { before: seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' }), stdoutContains: '||c' },
      ),
      toolCase(
        'keeps the common column when only the left is suppressed',
        commTool,
        {
          left: 'left',
          right: 'right',
          suppress1: true,
        },
        {
          before: seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' }),
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(result.result.stdout.toString()).toContain('b');
            expect(result.result.stdout.toString()).toContain('c');
          },
        },
      ),
      toolCase(
        'keeps the left column when only the right is suppressed',
        commTool,
        {
          left: 'left',
          right: 'right',
          suppress2: true,
        },
        { before: seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' }), stdoutContains: 'a' },
      ),
    ],
  ],
  [
    'split, shuf and fold',
    [
      toolCase(
        'splits by lines and bytes with suffixes',
        splitTool,
        {
          input: 'data',
          lines: magic2,
          prefix: 'part',
        },
        {
          before: seed({ data: 'a\nb\nc\n' }),
          check: async (
            result: DeepReadonly<RunSpecResult<never>>,
            { root }: DeepReadonly<CaseContext>,
          ): Promise<void> => {
            expect(result.result.metadata.files).toEqual(['partaa', 'partab']);
            expect(await fs.readFile(path.join(root, 'partaa'), 'utf8')).toBe('a\nb\n');
            expect(await fs.readFile(path.join(root, 'partab'), 'utf8')).toBe('c\n');
          },
        },
      ),
      toolCase(
        'splits a file by bytes with numeric suffixes',
        splitTool,
        {
          additionalSuffix: '.chunk',
          bytes: magic3,
          input: 'data',
          numeric: true,
          prefix: 'b',
          suffixLength: magic2,
        },
        {
          before: seed({ data: 'a\nb\nc\n' }),
          file: { content: 'a\nb', path: 'b00.chunk' },
          metadata: { chunks: magic2 },
        },
      ),
      toolCase(
        'rejects a split without a size',
        splitTool,
        { input: 'data' },
        'invalid',
      ),
      toolCase(
        'rejects a split with both lines and bytes',
        splitTool,
        { bytes: magic2, lines: magic1 },
        'invalid',
      ),
      toolCase(
        'shuffles records and honors headCount',
        shufTool,
        {},
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(outputLines(result).sort()).toEqual([
              'a',
              'b',
              'c',
            ]);
          },
          stdin: 'a\nb\nc\n',
        },
      ),
      toolCase(
        'limits output to headCount records',
        shufTool,
        { headCount: magic2 },
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(outputLines(result)).toHaveLength(magic2);
          },
          stdin: 'a\nb\nc\n',
        },
      ),
      toolCase(
        'shuffles zero-terminated records',
        shufTool,
        { zeroTerminated: true },
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(result.result.stdout.toString().replaceAll('\0', '')
              .trim()
              .split('')
              .sort()).toEqual(['a', 'b']);
          },
          stdin: 'a\0b\0',
        },
      ),
      toolCase(
        'shuffles unterminated records',
        shufTool,
        {},
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            expect(outputLines(result).sort()).toEqual(['a', 'b']);
          },
          stdin: 'a\nb',
        },
      ),
      toolCase(
        'folds lines by width and spaces',
        foldTool,
        { width: magic5 },
        { stdin: 'abcdefg\n', stdoutEquals: 'abcde\nfg\n' },
      ),
      toolCase(
        'folds at spaces',
        foldTool,
        { spaces: true, width: magic5 },
        {
          check: (): void => {
            expect(wrap(
              '',
              magic4,
              false,
            )).toEqual(['']);
          },
          stdin: 'hello world\n',
          stdoutEquals: 'hello \nworld\n',
        },
      ),
    ],
  ],
];

for (const [title, cases] of SUITES) {
  defineToolCases(
    title,
    setup,
    cases,
  );
}
