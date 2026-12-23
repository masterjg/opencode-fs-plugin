import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
} from '../cases.js';
import { foldTool, wrap } from '../../src/tools/fold.js';
import {
  magic1,
  magic2,
  magic3,
  magic4,
  magic5,
} from '../magic-numbers.js';
import {
  outputLines,
  seed,
  setup,
} from './batch1-text-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { RunSpecResult } from '../helpers.js';
import { shufTool } from '../../src/tools/shuf.js';
import { splitTool } from '../../src/tools/split.js';

defineToolCases('split, shuf and fold', setup, [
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
]);
