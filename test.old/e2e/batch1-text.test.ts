import type { BeforeHook, CheckHook } from '../case-builder.js';
import { defineBatchSuite, repeatHooks } from './batch1-suite.js';
import {
  FIVE,
  FOUR,
  ONE,
  SEVEN,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import { seed, setup } from './batch1-text-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { RunSpecResult } from '../helpers.js';

const Q1: unknown = fixtureSuite('tac, rev and nl', [
  {
    expect: { stdin: 'a\nb\n', stdoutEquals: 'b\na\n' },
    input: { },
    name: 'reverses lines and characters',
    tool: 'tac',
  },
  {
    expect: stateExpect({ check: ZERO, stdin: 'a\nb' }),
    input: { },
    name: 'reverses lines without a trailing newline',
    tool: 'tac',
  },
  {
    expect: stateExpect({ check: TWO, stdin: 'a\n\nb\n' }),
    input: {
      all: true,
      separator: ':',
      start: hookValue(ZERO),
      width: hookValue(ONE),
    },
    name: 'numbers every line from a start with width and separator',
    tool: 'nl',
  },
]);
const expectStdout = function expectStdout(value: string): CheckHook {
  return (result): void => {
    expect(result.result.stdout.toString()).toBe(value);
  };
};
const Q1C = [
  expectStdout('b\na\n'),
  expectStdout('ba\ndc'),
  expectStdout('  5:a\n  6:\n  7:b\n'),
] satisfies readonly CheckHook[];
const Q1V: readonly unknown[] = [FIVE, THREE];
defineBatchSuite(Q1, { ...{ check: Q1C, setup }, ...{ values: Q1V } });

const Q2: unknown = fixtureSuite('paste and comm', [
  {
    expect: stateExpect({ before: ZERO, stdoutEquals: 'a:1\nb:2\n:3\n' }),
    input: { delimiters: ':', paths: ['first', 'second'] },
    name: 'merges files in parallel and serial mode',
    tool: 'paste',
  },
  {
    expect: stateExpect({ before: ONE, stdoutEquals: 'a:b\n' }),
    input: {
      delimiters: ':-',
      paths: ['first'],
      serial: true,
    },
    name: 'cycles delimiters in serial mode',
    tool: 'paste',
  },
  {
    expect: { stdin: 'x\ny\n', stdoutEquals: 'x\ty\n' },
    input: { serial: true },
    name: 'pastes stdin serially',
    tool: 'paste',
  },
  {
    expect: stateExpect({ before: TWO, stdoutEquals: 'a\n\tb\n\t\tc\n\td\ne\n' }),
    input: { left: 'left', right: 'right' },
    name: 'compares sorted files with column suppression',
    tool: 'comm',
  },
  {
    expect: stateExpect({ before: THREE, stdoutEquals: 'b\nd\n' }),
    input: {
      left: 'left',
      right: 'right',
      suppress1: true,
      suppress3: true,
    },
    name: 'suppresses the left and common columns',
    tool: 'comm',
  },
  {
    expect: stateExpect({ before: FOUR, stdoutEquals: 'a\ne\n' }),
    input: {
      left: 'left',
      right: 'right',
      suppress2: true,
      suppress3: true,
    },
    name: 'suppresses the right and common columns',
    tool: 'comm',
  },
  {
    expect: stateExpect({ before: FIVE, stdoutContains: '||c' }),
    input: {
      left: 'left',
      outputDelimiter: '|',
      right: 'right',
    },
    name: 'joins common lines with a custom delimiter',
    tool: 'comm',
  },
  {
    expect: stateExpect({ before: SIX, check: ZERO }),
    input: {
      left: 'left',
      right: 'right',
      suppress1: true,
    },
    name: 'keeps the common column when only the left is suppressed',
    tool: 'comm',
  },
  {
    expect: stateExpect({ before: SEVEN, stdoutContains: 'a' }),
    input: {
      left: 'left',
      right: 'right',
      suppress2: true,
    },
    name: 'keeps the left column when only the right is suppressed',
    tool: 'comm',
  },
]);
const seedCompare = seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' });
const Q2B: readonly BeforeHook[] = [
  seed({ first: 'a\nb\n', second: '1\n2\n3\n' }),
  seed({ first: 'a\nb\n' }),
  ...repeatHooks(seedCompare, SIX),
];
const Q2C: readonly CheckHook[] = [
  (result: DeepReadonly<RunSpecResult<never>>): void => {
    expect(result.result.stdout.toString()).toContain('b');
    expect(result.result.stdout.toString()).toContain('c');
  },
];
defineBatchSuite(Q2, { ...{ before: Q2B, check: Q2C }, ...{ setup } });
