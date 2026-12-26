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

const Q1: unknown = [
  [
    'hash, du and df cover multiple paths and flags',
    hookSetup(ZERO),
    [
      {
        expect: stateExpect({ check: ZERO }),
        input: { algorithm: 'sha512', files: ['alpha', 'bravo'] },
        name: 'hashes every file',
        tool: 'hash',
      },
      {
        expect: { stdoutContains: 'alpha' },
        input: {
          human: true,
          paths: ['alpha'],
          total: true,
        },
        name: 'reports file usage',
        tool: 'du',
      },
      {
        expect: { stdoutContains: 'dir' },
        input: {
          all: true,
          follow: true,
          maxDepth: hookValue(ZERO),
          paths: ['dir'],
        },
        name: 'reports recursive usage',
        tool: 'du',
      },
      {
        expect: { stdoutContains: 'Inodes' },
        input: { inodes: true, printType: true },
        name: 'reports inode usage',
        tool: 'df',
      },
      {
        expect: { stdoutContains: 'Filesystem' },
        input: { },
        name: 'reports filesystem usage',
        tool: 'df',
      },
      {
        expect: stateExpect({ check: ONE }),
        input: { },
        name: 'reports default usage',
        tool: 'du',
      },
      {
        expect: { stdoutContains: '.' },
        input: { oneFileSystem: true, paths: ['.'] },
        name: 'stays on one filesystem',
        tool: 'du',
      },
      {
        expect: { stdoutEquals: '' },
        input: { paths: [] },
        name: 'prints nothing for an empty path list',
        tool: 'du',
      },
    ],
  ],
];

const HOOKS: unknown = {
  check: [{ lines: TWO }, { longer: ZERO }],
  setup: [
    {
      entries: {
        ...withProperty('alpha', 'a'),
        ...withProperty('bravo', 'b'),
        ...withProperty('dir/a', 'a'),
      },
    },
  ],
  values: [ONE],
};

export const HASH_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
