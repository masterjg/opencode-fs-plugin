import type { BeforeHook, CheckHook } from '../case-builder.js';
import {
  defineBatchSuite,
  repeatHooks,
  writeHook,
} from './batch1-suite.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import {
  FOUR,
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { expect } from 'vitest';
import { setup } from './batch1-binary-support.js';

const Q1: unknown = fixtureSuite('binary tool cases', [
  {
    expect: stateExpect({ before: ZERO, check: ZERO }),
    input: { paths: ['data'], width: hookValue(ZERO) },
    name: 'dumps hex with offsets',
    tool: 'od',
  },
  {
    expect: stateExpect({ before: ONE, stdoutContains: '656c' }),
    input: {
      length: hookValue(ONE),
      offset: hookValue(TWO),
      paths: ['data'],
    },
    name: 'slices the dump',
    tool: 'od',
  },
  {
    expect: { stdin: 'abc\u0000hello world\u0000xy', stdoutEquals: 'hello world\n' },
    input: { },
    name: 'filters printable runs',
    tool: 'strings',
  },
  {
    expect: { stdin: 'abc\u0000hello\u0000', stdoutEquals: 'abc\nhello\n' },
    input: { minLength: hookValue(ONE) },
    name: 'honors the minimum run length',
    tool: 'strings',
  },
]);
const seedData = writeHook({ data: 'hello\n' });
const Q1B: readonly BeforeHook[] = [...repeatHooks(seedData, TWO)];
const Q1C: readonly CheckHook[] = [
  (result): void => {
    expect(result.result.stdout.toString()).toMatch(/00000000: 6865 6c6c\s+hell/u);
    expect(result.result.stdout.toString()).toContain('00000004: 6f0a');
  },
];
const Q1V: readonly unknown[] = [...[FOUR, TWO], ...[ONE]];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
