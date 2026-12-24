import { hookSetup, stateExpect } from '../fixture-values.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { OCTAL_755 } from '../../src/core/numbers-base.js';
import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'ls covers hidden, sort, recursive, links and type markers',
    hookSetup(ZERO),
    [
      {
        expect: stateExpect({ check: ZERO }),
        input: { almostAll: true, sortBy: 'none' },
        name: 'lists almost all entries',
        tool: 'ls',
      },
      {
        expect: stateExpect({ check: ONE }),
        input: { classify: true, long: true },
        name: 'marks entry types',
        tool: 'ls',
      },
      {
        expect: { stdoutContains: 'dir' },
        input: { all: true, recursive: true },
        name: 'recurses into directories',
        tool: 'ls',
      },
      {
        expect: { stdoutContains: 'dir' },
        input: { directory: true, paths: ['dir'] },
        name: 'lists a directory itself',
        tool: 'ls',
      },
      {
        expect: { stdoutContains: 'alpha' },
        input: { sortBy: 'time' },
        name: 'sorts by time',
        tool: 'ls',
      },
      {
        expect: { stdoutContains: 'alpha' },
        input: { inode: true },
        name: 'shows inode numbers',
        tool: 'ls',
      },
    ],
  ],
  [
    'stat covers follow, escapes and filesystem output',
    hookSetup(ONE),
    [
      {
        expect: { stdoutContains: 'regular file' },
        input: { follow: true, paths: ['link'] },
        name: 'follows a symlink',
        tool: 'stat',
      },
      {
        expect: { stdoutContains: '\n\t\\alpha' },
        input: { format: '\\n\\t\\\\%n', paths: ['alpha'] },
        name: 'interprets format escapes',
        tool: 'stat',
      },
      {
        expect: { stdoutContains: 'Inodes' },
        input: { filesystem: true, paths: ['alpha'] },
        name: 'prints filesystem information',
        tool: 'stat',
      },
    ],
  ],
];

const HOOKS: unknown = {
  check: [
    { hasLacks: ['.hidden', ' .'] },
    {
      markers: [
        'link@',
        'dir/',
        'run*',
      ],
    },
  ],
  setup: [
    [
      {
        entries: {
          ...withProperty('alpha', 'a'),
          ...withProperty('dir', null),
          ...withProperty('link', { symlink: 'alpha' }),
          ...withProperty('.hidden', 'h'),
          ...withProperty('run', 'x'),
        },
      },
      { chmod: { run: OCTAL_755 } },
    ],
    { entries: { alpha: 'x', link: { symlink: 'alpha' } } },
  ],
};

export const LS_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
