import type { BeforeHook, CheckHook } from '../case-builder.js';
import { defineBatchSuite, repeatHooks } from './batch1-suite.js';
import {
  EIGHT,
  FIVE,
  FOUR,
  NINE,
  NUMBER_80,
  ONE,
  SEVEN,
  SIX,
  TEN,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { FIXTURES, setup } from './batch1-coverage-support.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { RunSpecResult } from '../helpers.js';

const Q1: unknown = fixtureSuite('path inputs for filters', [
  {
    expect: stateExpect({ before: ZERO, stdoutEquals: 'bb\naa\n' }),
    input: { paths: ['a'] },
    name: 'reads files for tac, rev, nl, fold, shuf and strings: tac',
    tool: 'tac',
  },
  {
    expect: stateExpect({ before: ONE, stdoutEquals: 'aa\nbb\n' }),
    input: { paths: ['a'] },
    name: 'reads files for tac, rev, nl, fold, shuf and strings: rev',
    tool: 'rev',
  },
  {
    expect: stateExpect({ before: TWO, stdoutContains: ' 1\taa' }),
    input: { paths: ['a'], width: hookValue(ZERO) },
    name: 'reads files for tac, rev, nl, fold, shuf and strings: nl',
    tool: 'nl',
  },
  {
    expect: stateExpect({ before: THREE, stdoutEquals: 'a\na\nb\nb\n' }),
    input: { paths: ['a'], width: hookValue(ONE) },
    name: 'reads files for tac, rev, nl, fold, shuf and strings: fold',
    tool: 'fold',
  },
  {
    expect: stateExpect({ before: FOUR, check: ZERO }),
    input: { paths: ['a'] },
    name: 'reads files for tac, rev, nl, fold, shuf and strings: shuf',
    tool: 'shuf',
  },
  {
    expect: stateExpect({ before: FIVE, stdoutEquals: 'hello\nworld\n' }),
    input: { paths: ['bin'] },
    name: 'reads files for tac, rev, nl, fold, shuf and strings: strings',
    tool: 'strings',
  },
  {
    expect: stateExpect({ before: SIX, check: ONE }),
    input: { paths: ['long'] },
    name: 'encodes and decodes base64 files with the default wrap: encode',
    tool: 'base64',
  },
  {
    expect: stateExpect({ before: SEVEN, stdoutEquals: 'hello' }),
    input: { decode: true, paths: ['b64'] },
    name: 'encodes and decodes base64 files with the default wrap: decode',
    tool: 'base64',
  },
  {
    expect: stateExpect({ before: EIGHT, stdoutEquals: '' }),
    input: { paths: ['empty'] },
    name: 'handles empty od output and default paste delimiters: od empty',
    tool: 'od',
  },
  {
    expect: stateExpect({ before: NINE, stdoutEquals: 'a\tb\n' }),
    input: { paths: ['a', 'b'] },
    name: 'handles empty od output and default paste delimiters: paste columns',
    tool: 'paste',
  },
  {
    expect: stateExpect({ before: TEN, stdoutEquals: 'a\nb\n' }),
    input: { paths: ['a', 'b'], serial: true },
    name: 'handles empty od output and default paste delimiters: paste serial',
    tool: 'paste',
  },
]);
const seedA = FIXTURES.one('a', 'aa\nbb\n');
const Q1B: readonly BeforeHook[] = [
  ...repeatHooks(seedA, FIVE),
  FIXTURES.one('bin', Buffer.from('hello\0world')),
  FIXTURES.one('long', 'x'.repeat(NUMBER_80)),
  FIXTURES.one('b64', 'aGVsbG8='),
  FIXTURES.one('empty', ''),
  ...repeatHooks(FIXTURES.pair, TWO),
];
const Q1C: readonly CheckHook[] = [
  (result: DeepReadonly<RunSpecResult<never>>): void => expect(result.result.stdout.toString().trim()
    .split('\n')
    .sort()).toEqual(['aa', 'bb']),
  (result): void => expect(result.result.stdout.toString().split('\n')
    .filter(Boolean)).toHaveLength(TWO),
];
const Q1V: readonly unknown[] = [TWO, ONE];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
