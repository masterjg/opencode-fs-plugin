import { hookSetup, stateExpect } from '../fixture-values.js';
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
    'gzip, mktemp and trash cover force, suffix and collisions',
    hookSetup(ZERO),
    [
      {
        expect: { },
        input: { keep: true, paths: ['alpha'] },
        name: 'keeps the source file',
        tool: 'gzip',
      },
      {
        expect: stateExpect({ before: ZERO }),
        input: { force: true, paths: ['alpha'] },
        name: 'overwrites an existing archive with force',
        tool: 'gzip',
      },
      {
        expect: 'invalid',
        input: { },
        name: 'rejects gzip without paths',
        tool: 'gzip',
      },
      {
        expect: 'invalid',
        input: { },
        name: 'rejects gunzip without paths',
        tool: 'gunzip',
      },
      {
        expect: stateExpect({ before: ONE, check: ZERO }),
        input: { paths: ['one/same', 'two/same'] },
        name: 'resolves trash collisions',
        tool: 'trash',
      },
      {
        expect: stateExpect({ check: ONE }),
        input: {
          suffix: '.suf',
          template: 'x.XXX',
          tmpdir: '.',
        },
        name: 'creates a suffixed temporary file',
        tool: 'mktemp',
      },
      {
        expect: stateExpect({ check: TWO }),
        input: {
          directory: true,
          template: 'd.XXX',
          tmpdir: '.',
        },
        name: 'creates a temporary directory',
        tool: 'mktemp',
      },
      {
        expect: 'invalid',
        input: { template: 'bad', tmpdir: '.' },
        name: 'rejects a template without a random run',
        tool: 'mktemp',
      },
    ],
  ],
];

const HOOKS: unknown = {
  before: [
    {
      entries: {
        ...withProperty('a.gz', 'old'),
      },
    },
    [
      {
        entries: {
          ...withProperty('one/same', '1'),
          ...withProperty('two/same', '2'),
        },
      },
      { dataHome: true },
    ],
  ],
  check: [
    { trash: ['same', 'same.1'] },
    { has: '.suf' },
    { exists: true },
  ],
  setup: [{ entries: { alpha: 'a' } }],
};

export const ARCHIVE_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
