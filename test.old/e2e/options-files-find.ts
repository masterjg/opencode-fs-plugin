import {
  hookSetup,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';
import { withProperty } from '../values.js';

/** Builds one find option case row. */
const findCase = (
  name: string,
  input: Readonly<Record<string, unknown>>,
  expectation: unknown = { stdoutContains: 'a' },
): Readonly<Record<string, unknown>> => ({
  expect: expectation,
  input,
  name,
  tool: 'find',
});

const Q1: unknown = [
  [
    'find covers hidden, depth, time, print0 and sort controls',
    hookSetup(ZERO),
    [
      findCase('finds a hidden file by name', { name: '.hidden', paths: ['dir'] }, {
        stdoutContains: '.hidden',
      }),
      findCase(
        'limits depth on both ends',
        {
          maxDepth: hookValue(ZERO),
          minDepth: hookValue(ZERO),
          paths: ['dir'],
        },
        stateExpect({ check: ZERO }),
      ),
      findCase('filters by modification minutes', { mmin: '-1', paths: ['dir'] }),
      findCase(
        'leaves output unsorted',
        { paths: ['dir'], sort: false },
        stateExpect({ check: ONE }),
      ),
      findCase(
        'defaults to the sandbox root',
        { },
        { stdoutContains: 'dir' },
      ),
      findCase('finds a name case-insensitively', { iname: 'A', paths: ['dir'] }),
      findCase(
        'prints NUL-terminated paths',
        { paths: ['dir'], print0: true },
        { stdoutContains: '\u0000' },
      ),
      findCase('matches a path pattern', { pathPattern: '**/sub', paths: ['dir'] }, {
        stdoutContains: 'sub',
      }),
      findCase(
        'prints only the root at depth zero',
        { maxDepth: hookValue(ONE), paths: ['dir'] },
        { stdoutContains: 'dir' },
      ),
      findCase('finds empty directories', { empty: true, paths: ['dir'] }, {
        stdoutContains: 'empty',
      }),
      findCase('filters by size', { paths: ['dir'], size: '1' }),
      findCase(
        'prints nothing without a match',
        { name: 'nothing', paths: ['dir'] },
        { stdoutEquals: '' },
      ),
      findCase('follows symlinks', { follow: true, paths: ['dir'] }, {
        stdoutContains: 'dir',
      }),
      findCase('filters by negative size', { paths: ['dir'], size: '-2' }),
      findCase(
        'prints nothing for a symlink type',
        { paths: ['dir'], type: 'l' },
        { stdoutEquals: '' },
      ),
      findCase('filters by recent minutes', { mmin: '-1', paths: ['dir'] }),
      findCase('matches an exact size', { paths: ['dir'], size: '1' }),
    ],
  ],
];

const HOOKS: unknown = {
  check: [{ hasLacks: ['deep', 'dir/a'] }, { longer: ZERO }],
  setup: [
    {
      entries: {
        ...withProperty('dir/.hidden', 'x'),
        ...withProperty('dir/a', 'x'),
        ...withProperty('dir/sub/deep', 'x'),
        ...withProperty('dir/empty', null),
      },
    },
  ],
  values: [TWO, ZERO],
};

export const FIND_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
