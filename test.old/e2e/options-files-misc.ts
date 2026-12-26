import {
  hookSetup,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: unknown = [
  [
    'covers remaining path, format and error branches',
    hookSetup(ZERO),
    [
      {
        expect: { stdoutEquals: 'a\nb\nb\n' },
        input: { paths: ['text'] },
        name: 'sorts a file',
        tool: 'sort',
      },
      {
        expect: { stdoutEquals: 'b\na\nb\n' },
        input: { paths: ['text'] },
        name: 'passes duplicate lines through uniq',
        tool: 'uniq',
      },
      {
        expect: { stdoutContains: 'x' },
        input: {
          paths: ['text'],
          set1: 'a',
          set2: 'x',
        },
        name: 'translates a file',
        tool: 'tr',
      },
      {
        expect: { stdin: '[\n', stdoutEquals: 'x\n' },
        input: { set1: '[', set2: 'x' },
        name: 'accepts a literal bracket',
        tool: 'tr',
      },
      {
        expect: { stdin: 'a\r', stdoutContains: 'X' },
        input: { set1: '\\r', set2: 'X' },
        name: 'translates a carriage return',
        tool: 'tr',
      },
      {
        expect: { },
        input: { date: '@0', paths: ['exact'] },
        name: 'touches an epoch timestamp',
        tool: 'touch',
      },
      {
        expect: 'invalid',
        input: { date: '@bad', paths: ['exact'] },
        name: 'rejects a malformed date',
        tool: 'touch',
      },
      {
        expect: { stdoutEquals: '%' },
        input: { format: '%', paths: ['exact'] },
        name: 'prints a literal percent',
        tool: 'stat',
      },
      {
        expect: { stdoutContains: '==>' },
        input: {
          lines: hookValue(ZERO),
          paths: ['alpha', 'a2'],
          verbose: true,
        },
        name: 'labels verbose tails',
        tool: 'tail',
      },
      {
        expect: { stdoutContains: 'a' },
        input: { all: true, paths: ['alpha'] },
        name: 'reports usage for a hard-linked file',
        tool: 'du',
      },
      {
        expect: { stdoutContains: 'a' },
        input: { mtime: '0', paths: ['alpha'] },
        name: 'filters by exact age',
        tool: 'find',
      },
      {
        expect: { },
        input: {
          archive: 'archive.tar',
          mode: 'create',
          paths: ['archive'],
        },
        name: 'creates an archive',
        tool: 'tar',
      },
      {
        expect: stateExpect({ before: ZERO, exists: [{ path: 'newdir/archive', value: true }] }),
        input: {
          archive: 'archive.tar',
          directory: 'newdir',
          mode: 'extract',
        },
        name: 'extracts an archive',
        tool: 'tar',
      },
    ],
  ],
];

const HOOKS: unknown = {
  before: [
    {
      run: [
        'tar',
        {
          archive: 'archive.tar',
          mode: 'create',
          paths: ['archive'],
        },
      ],
    },
  ],
  setup: [
    {
      entries: {
        a2: 'a',
        alpha: 'a',
        archive: null,
        exact: 'x',
        hard: { hardlink: 'alpha' },
        text: 'b\na\nb\n',
      },
    },
  ],
  values: [ONE],
};

export const MISC_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
