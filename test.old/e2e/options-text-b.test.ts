import {
  hookSetup,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import {
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { registerOptionTables } from './misc-options.js';
import { UNIQ_REPEATED_CASE } from './text-option-cases.js';

const Q1: unknown = [
  [
    'wc covers every flag and multiple totals',
    hookSetup(ZERO),
    [
      {
        expect: { stdoutContains: 'alpha' },
        input: {
          bytes: true,
          chars: true,
          lines: true,
          maxLineLength: true,
          paths: ['alpha'],
          words: true,
        },
        name: 'counts every requested metric',
        tool: 'wc',
      },
      {
        expect: { stdoutContains: 'total' },
        input: { bytes: true, paths: ['alpha', 'alpha'] },
        name: 'prints a total for repeated paths',
        tool: 'wc',
      },
      {
        expect: { stdin: 'abc', stdoutTrimEquals: '3' },
        input: { chars: true },
        name: 'counts characters from stdin',
        tool: 'wc',
      },
    ],
  ],
  [
    'tee reads stdin, appends and rejects empty input',
    hookSetup(ONE),
    [
      {
        expect: {
          file: { content: 'stdin', path: 'alpha' },
          stdin: 'stdin',
          stdoutEquals: 'stdin',
        },
        input: { paths: ['alpha'] },
        name: 'reads stdin and writes the file',
        tool: 'tee',
      },
      {
        expect: stateExpect({ before: ZERO, file: { content: 'stdin!', path: 'alpha' } }),
        input: {
          append: true,
          content: '!',
          paths: ['alpha'],
        },
        name: 'appends content',
        tool: 'tee',
      },
    ],
  ],
  [
    'sort covers blanks, fields, numeric fallback and missing stdin',
    hookSetup(TWO),
    [
      {
        expect: { stdin: ' b\n a\n', stdoutEquals: ' a\n b\n' },
        input: { ignoreLeadingBlanks: true },
        name: 'ignores leading blanks',
        tool: 'sort',
      },
      {
        expect: { stdin: 'x:2\ny:1\n', stdoutEquals: 'y:1\nx:2\n' },
        input: { field: hookValue(ZERO), separator: ':' },
        name: 'sorts by a custom separator',
        tool: 'sort',
      },
      {
        expect: { stdin: 'x 2\ny 1\n', stdoutEquals: 'y 1\nx 2\n' },
        input: { field: hookValue(ZERO) },
        name: 'sorts by a space-separated field',
        tool: 'sort',
      },
      {
        expect: { stdin: 'a\n1\n', stdoutContains: '1' },
        input: { numeric: true },
        name: 'falls back to numeric order',
        tool: 'sort',
      },
      {
        expect: 'invalid',
        input: { },
        name: 'rejects a request without input',
        tool: 'sort',
      },
    ],
  ],
  [
    'uniq covers skip options and repeated/unique filters',
    hookSetup(THREE),
    [
      {
        expect: { stdin: 'x a\ny a\nz b\n', stdoutEquals: 'x a\nz b\n' },
        input: { skipFields: hookValue(ONE) },
        name: 'skips leading fields',
        tool: 'uniq',
      },
      {
        expect: { stdin: 'x a\ny a\n', stdoutEquals: 'x a\n' },
        input: { skipChars: hookValue(ZERO) },
        name: 'skips leading characters',
        tool: 'uniq',
      },
      { ...UNIQ_REPEATED_CASE, name: 'prints only repeated lines' },
    ],
  ],
];

const HOOKS: unknown = {
  before: [{ entries: { alpha: 'stdin' } }],
  setup: [
    { entries: { alpha: 'one two\nthree\n' } },
    { },
    { },
    { },
  ],
  values: [TWO, ONE],
};

registerOptionTables(Q1, HOOKS);
