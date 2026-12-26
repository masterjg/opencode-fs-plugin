import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type BeforeHook,
  buildToolCases,
  type CheckHook,
} from '../case-builder.js';
import type { CaseContext, ToolCase } from '../cases.js';
import {
  FIVE,
  FOUR,
  NUMBER_90,
  ONE,
  SEVEN,
  SIX,
  TEN,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { hookValue, stateExpect } from '../fixture-values.js';
import { repeatHooks, writeHook } from './batch1-suite.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { seed } from './batch1-branches-support.js';

/** CASES_A branch cases. */
const Q1: unknown = [
  {
    expect: { stdin: '', stdoutEquals: '' },
    input: { },
    name: 'handles empty inputs and missing-newline records: tac reads empty stdin',
    tool: 'tac',
  },
  {
    expect: { stdin: '', stdoutEquals: '' },
    input: { },
    name: 'handles empty inputs and missing-newline records: shuf reads empty stdin',
    tool: 'shuf',
  },
  {
    expect: { stdin: '', stdoutEquals: '' },
    input: { serial: true },
    name: 'handles empty inputs and missing-newline records: paste serial reads empty stdin',
    tool: 'paste',
  },
  {
    expect: { stdin: 'a', stdoutEquals: '     1\ta' },
    input: { },
    name: 'handles empty inputs and missing-newline records: nl numbers a last line without a newline',
    tool: 'nl',
  },
  {
    expect: { stdin: 'short', stdoutEquals: '' },
    input: { minLength: hookValue(ZERO) },
    name: 'handles empty inputs and missing-newline records: strings drops runs below the minimum length',
    tool: 'strings',
  },
  {
    expect: stateExpect({ check: ZERO, stdin: hookValue(ONE) }),
    input: { },
    name: 'handles empty inputs and missing-newline records: fold wraps a long line',
    tool: 'fold',
  },
  {
    expect: { stdin: 'abcdefgh ij\n', stdoutEquals: 'abc\ndef\ngh \nij\n' },
    input: { spaces: true, width: hookValue(TWO) },
    name: 'handles empty inputs and missing-newline records: fold breaks at spaces',
    tool: 'fold',
  },
  {
    expect: stateExpect({ before: ZERO, metadata: { chunks: hookValue(FOUR) } }),
    input: {
      bytes: hookValue(THREE),
      input: 'empty',
      prefix: 'b',
    },
    name: 'handles empty inputs and missing-newline records: split an empty file by bytes',
    tool: 'split',
  },
  {
    expect: stateExpect({ before: ONE, metadata: { chunks: hookValue(FOUR) } }),
    input: {
      input: 'empty',
      lines: hookValue(FIVE),
      prefix: 'l',
    },
    name: 'handles empty inputs and missing-newline records: split an empty file by lines',
    tool: 'split',
  },
  {
    expect: stateExpect({ before: TWO, metadata: { chunks: hookValue(FIVE) } }),
    input: {
      input: 'noeol',
      lines: hookValue(FOUR),
      prefix: 'n',
    },
    name: 'handles empty inputs and missing-newline records: split a file without a final newline',
    tool: 'split',
  },
  {
    expect: stateExpect({ before: THREE, metadata: { bytes: hookValue(FIVE) } }),
    input: {
      blockSize: hookValue(FIVE),
      count: hookValue(FOUR),
      input: 'data',
    },
    name: 'covers dd limits and comm read failures: dd limits the copy count',
    tool: 'dd',
  },
  {
    expect: stateExpect({ before: FOUR, metadata: { bytes: hookValue(SEVEN) } }),
    input: {
      blockSize: hookValue(THREE),
      input: 'data',
      output: 'empty-out',
      skip: hookValue(SIX),
    },
    name: 'covers dd limits and comm read failures: dd skips past the end',
    tool: 'dd',
  },
  {
    expect: stateExpect({ before: FIVE, error: 'not-file' }),
    input: { left: 'dir', right: 'data' },
    name: 'covers dd limits and comm read failures: comm rejects a directory input',
    tool: 'comm',
  },
];
const seedDir = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await writeHook({ data: '0123456789' })({ root, sb });
  await fs.mkdir(path.join(root, 'dir'));
};
const Q1B: readonly BeforeHook[] = [
  ...repeatHooks(seed({ empty: '' }), TWO),
  seed({ noeol: 'a\nb' }),
  ...repeatHooks(seed({ data: '0123456789' }), TWO),
  seedDir,
];
const Q1C: readonly CheckHook[] = [
  (result): void => expect(result.result.stdout.toString().split('\n')
    .filter(Boolean)).toHaveLength(TWO),
];
const LONG_LINE: string = `${'x'.repeat(NUMBER_90)}\n`;
const Q1_HEAD: readonly unknown[] = [...[TEN, LONG_LINE], ...[THREE, FOUR]];
const Q1_TAIL: readonly unknown[] = [...[ONE, TWO], ...[FIVE, ZERO]];
const Q1V: readonly unknown[] = [...Q1_HEAD, ...Q1_TAIL];
const Q1H = { ...{ before: Q1B, check: Q1C }, ...{ values: Q1V } };
export const CASES_A: readonly ToolCase[] = buildToolCases(Q1, Q1H);
