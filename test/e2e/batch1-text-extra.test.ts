import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { BeforeHook, CheckHook } from '../case-builder.js';
import { defineBatchSuite, repeatHooks } from './batch1-suite.js';
import {
  FIVE,
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import {
  outputLines,
  seed,
  setup,
} from './batch1-text-support.js';
import { expect } from 'vitest';
import { wrap } from '../../src/tools/fold.js';

const Q1: unknown = fixtureSuite('split, shuf and fold', [
  {
    expect: stateExpect({ before: ZERO, check: ZERO }),
    input: {
      input: 'data',
      lines: hookValue(ZERO),
      prefix: 'part',
    },
    name: 'splits by lines and bytes with suffixes',
    tool: 'split',
  },
  {
    expect: stateExpect({
      before: ONE,
      file: { content: 'a\nb', path: 'b00.chunk' },
      metadata: { chunks: hookValue(ZERO) },
    }),
    input: {
      additionalSuffix: '.chunk',
      bytes: hookValue(ONE),
      input: 'data',
      numeric: true,
      prefix: 'b',
      suffixLength: hookValue(ZERO),
    },
    name: 'splits a file by bytes with numeric suffixes',
    tool: 'split',
  },
  {
    expect: 'invalid',
    input: { input: 'data' },
    name: 'rejects a split without a size',
    tool: 'split',
  },
  {
    expect: 'invalid',
    input: { bytes: hookValue(ZERO), lines: hookValue(TWO) },
    name: 'rejects a split with both lines and bytes',
    tool: 'split',
  },
  {
    expect: stateExpect({ check: ONE, stdin: 'a\nb\nc\n' }),
    input: { },
    name: 'shuffles records and honors headCount',
    tool: 'shuf',
  },
  {
    expect: stateExpect({ check: TWO, stdin: 'a\nb\nc\n' }),
    input: { headCount: hookValue(ZERO) },
    name: 'limits output to headCount records',
    tool: 'shuf',
  },
  {
    expect: stateExpect({ check: THREE, stdin: 'a\u0000b\u0000' }),
    input: { zeroTerminated: true },
    name: 'shuffles zero-terminated records',
    tool: 'shuf',
  },
  {
    expect: stateExpect({ check: FOUR, stdin: 'a\nb' }),
    input: { },
    name: 'shuffles unterminated records',
    tool: 'shuf',
  },
  {
    expect: { stdin: 'abcdefg\n', stdoutEquals: 'abcde\nfg\n' },
    input: { width: hookValue(THREE) },
    name: 'folds lines by width and spaces',
    tool: 'fold',
  },
  {
    expect: stateExpect({
      check: FIVE,
      stdin: 'hello world\n',
      stdoutEquals: 'hello \nworld\n',
    }),
    input: { spaces: true, width: hookValue(THREE) },
    name: 'folds at spaces',
    tool: 'fold',
  },
]);
const seedData = seed({ data: 'a\nb\nc\n' });
const Q1B: readonly BeforeHook[] = [...repeatHooks(seedData, TWO)];
const Q1C: readonly CheckHook[] = [
  async (result, { root }): Promise<void> => {
    expect(result.result.metadata.files).toEqual(['partaa', 'partab']);
    expect(await fs.readFile(path.join(root, 'partaa'), 'utf8')).toBe('a\nb\n');
    expect(await fs.readFile(path.join(root, 'partab'), 'utf8')).toBe('c\n');
  },
  (result): void => {
    expect(outputLines(result).sort()).toEqual([
      'a',
      'b',
      'c',
    ]);
  },
  (result): void => {
    expect(outputLines(result)).toHaveLength(TWO);
  },
  (result): void => {
    expect(result.result.stdout.toString().replaceAll('\0', '')
      .trim()
      .split('')
      .sort()).toEqual(['a', 'b']);
  },
  (result): void => {
    expect(outputLines(result).sort()
      .join(',')).toBe('a,b');
  },
  (): void => {
    expect(wrap(
      '',
      FOUR,
      false,
    )).toEqual(['']);
  },
];
const Q1V: readonly unknown[] = [...[TWO, THREE], ...[ONE, FIVE]];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
