import {
  hookSetup,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import {
  ONE,
  TEN,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { registerOptionTables } from './misc-options.js';

const QUIET_LINES = {
  lines: hookValue(ZERO),
  paths: ['alpha', 'alpha'],
  quiet: true,
};
const LINES_BYTES = {
  bytes: hookValue(ZERO),
  lines: hookValue(ZERO),
  paths: ['alpha'],
};

const Q1: unknown = [
  [
    'cat handles tabs, non-printing bytes and missing input',
    hookSetup(ZERO),
    [
      {
        expect: { stdin: 'a\tb\n', stdoutContains: 'a^Ib' },
        input: { showTabs: true },
        name: 'expands tabs',
        tool: 'cat',
      },
      {
        expect: { stdin: 'a\u0001b\n', stdoutContains: '^A' },
        input: { showNonPrinting: true },
        name: 'marks non-printing bytes',
        tool: 'cat',
      },
      {
        expect: 'invalid',
        input: { },
        name: 'rejects a request without input',
        tool: 'cat',
      },
    ],
  ],
  [
    'head and tail cover quiet, bytes, stdin and option errors',
    hookSetup(ONE),
    [
      {
        expect: stateExpect({ check: ZERO }),
        input: QUIET_LINES,
        name: 'head suppresses headers when quiet',
        tool: 'head',
      },
      {
        expect: { stdin: 'abcdef', stdoutEquals: 'ab' },
        input: { bytes: hookValue(ONE) },
        name: 'head reads bytes from stdin',
        tool: 'head',
      },
      {
        expect: { stdin: 'a\nb\n', stdoutEquals: 'a\n' },
        input: { lines: hookValue(ZERO) },
        name: 'head reads lines from stdin',
        tool: 'head',
      },
      {
        expect: { stdoutEquals: '2\n3\n' },
        input: {
          lines: hookValue(ONE),
          paths: ['alpha'],
          skip: hookValue(ZERO),
        },
        name: 'head skips leading lines',
        tool: 'head',
      },
      {
        expect: { stdoutEquals: '' },
        input: {
          lines: hookValue(ONE),
          paths: ['alpha'],
          skip: hookValue(TWO),
        },
        name: 'head skips past the end',
        tool: 'head',
      },
      {
        expect: { stdin: 'a\nb\nc\n', stdoutEquals: 'b\n' },
        input: { lines: hookValue(ZERO), skip: hookValue(ZERO) },
        name: 'head skips lines from stdin',
        tool: 'head',
      },
      {
        expect: { stdin: 'a\nb', stdoutEquals: 'b' },
        input: { lines: hookValue(ZERO), skip: hookValue(ZERO) },
        name: 'head skips an unterminated line',
        tool: 'head',
      },
      {
        expect: 'invalid',
        input: {
          bytes: hookValue(ZERO),
          paths: ['alpha'],
          skip: hookValue(ZERO),
        },
        name: 'head rejects skip with bytes',
        tool: 'head',
      },
      {
        expect: 'invalid',
        input: LINES_BYTES,
        name: 'head rejects lines with bytes',
        tool: 'head',
      },
      {
        expect: stateExpect({ check: ONE }),
        input: QUIET_LINES,
        name: 'tail suppresses headers when quiet',
        tool: 'tail',
      },
      {
        expect: { stdin: 'abcdef', stdoutEquals: 'ef' },
        input: { bytes: hookValue(ONE) },
        name: 'tail reads bytes from stdin',
        tool: 'tail',
      },
      {
        expect: 'invalid',
        input: LINES_BYTES,
        name: 'tail rejects lines with bytes',
        tool: 'tail',
      },
    ],
  ],
];

const HOOKS: unknown = {
  check: [{ lacks: '==>' }, { lacks: '==>' }],
  setup: [{ }, { entries: { alpha: '1\n2\n3\n' } }],
  values: [
    ONE,
    TWO,
    TEN,
  ],
};

registerOptionTables(Q1, HOOKS);
