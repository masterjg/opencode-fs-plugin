import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import {
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { defineDecodedSuite } from './misc-options.js';
import { withProperty } from '../values.js';

const Q1: unknown = fixtureSuite('remaining option branches', [
  {
    expect: { stdin: '\u007f\n', stdoutContains: '^?' },
    input: { showNonPrinting: true },
    name: 'covers cat delete marker and cut file paths',
    tool: 'cat',
  },
  {
    expect: stateExpect({ before: ZERO, stdoutEquals: 'b\n' }),
    input: {
      delimiter: ':',
      fields: '2',
      paths: ['cut'],
    },
    name: 'cuts a field from a file',
    tool: 'cut',
  },
  {
    expect: stateExpect({ before: ONE, stdoutContains: 'directory' }),
    input: {
      left: 'dir',
      recursive: true,
      right: 'file',
    },
    name: 'covers diff file-versus-directory and directory recursion',
    tool: 'diff',
  },
  {
    expect: stateExpect({ before: TWO, exitCode: hookValue(ZERO) }),
    input: {
      left: 'dir',
      recursive: true,
      right: 'dir2',
    },
    name: 'reports differing files while recursing',
    tool: 'diff',
  },
  {
    expect: stateExpect({ before: THREE, stdoutContains: 'alpha' }),
    input: { paths: ['alpha'], type: 'f' },
    name: 'covers find with a file root',
    tool: 'find',
  },
  {
    expect: 'invalid',
    input: { pattern: 'x' },
    name: 'covers grep missing stdin and no-match outcomes',
    tool: 'grep',
  },
  {
    expect: { exitCode: hookValue(ZERO), stdin: 'a\n' },
    input: { pattern: 'zzz' },
    name: 'exits nonzero without a match',
    tool: 'grep',
  },
  {
    expect: stateExpect({ before: FOUR, stdoutContains: 'created' }),
    input: {
      destination: 'beta',
      sources: ['alpha'],
      symbolic: true,
      verbose: true,
    },
    name: 'covers ln verbose and sort/uniq/tail no-input errors',
    tool: 'ln',
  },
  {
    expect: 'invalid',
    input: { },
    name: 'rejects sort without input',
    tool: 'sort',
  },
  {
    expect: 'invalid',
    input: { },
    name: 'rejects uniq without input',
    tool: 'uniq',
  },
  {
    expect: 'invalid',
    input: { },
    name: 'rejects tail without input',
    tool: 'tail',
  },
  {
    expect: { stdin: 'a\\b\n', stdoutContains: 'axb' },
    input: { set1: '\\\\', set2: 'x' },
    name: 'covers tr backslash escapes and invalid ranges',
    tool: 'tr',
  },
  {
    expect: { stdin: 'a\tb\n', stdoutEquals: 'axb\n' },
    input: { set1: '\\n\\t\\r', set2: 'x' },
    name: 'translates escape sequences',
    tool: 'tr',
  },
  {
    expect: stateExpect({ check: ZERO, stdin: 'a' }),
    input: { set1: 'a-', set2: 'x' },
    name: 'accepts a trailing range dash',
    tool: 'tr',
  },
]);

const HOOKS: unknown = {
  before: [
    { entries: { cut: 'a:b:c' } },
    { entries: { dir: null, file: 'x' } },
    {
      entries: {
        ...withProperty('dir/sub/a', 'a'),
        ...withProperty('dir2/sub/a', 'b'),
      },
    },
    { entries: { alpha: 'x' } },
    { entries: { alpha: 'alpha' } },
  ],
  check: [{ exitCode: ZERO }],
  values: [ONE],
};

defineDecodedSuite(Q1, HOOKS);
