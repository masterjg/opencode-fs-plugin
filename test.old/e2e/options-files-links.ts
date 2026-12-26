import { hookSetup, stateExpect } from '../fixture-values.js';
import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';
import { ZERO } from '../../src/core/numbers.js';

const Q1: unknown = [
  [
    'ln and chmod cover multi-source, force, relative and no-follow errors',
    hookSetup(ZERO),
    [
      {
        expect: { exists: [{ path: 'dest/alpha', value: true }] },
        input: {
          destination: 'dest',
          sources: ['alpha', 'bravo'],
          symbolic: true,
        },
        name: 'links multiple sources into a directory',
        tool: 'ln',
      },
      {
        expect: 'not-directory',
        input: { destination: 'missing-dest', sources: ['alpha', 'bravo'] },
        name: 'requires a destination directory for multiple sources',
        tool: 'ln',
      },
      {
        expect: { },
        input: {
          destination: 'hard',
          noDereference: true,
          sources: ['alpha'],
        },
        name: 'creates a hard link without following',
        tool: 'ln',
      },
      {
        expect: stateExpect({ before: ZERO }),
        input: {
          destination: 'hard',
          force: true,
          noDereference: true,
          sources: ['alpha'],
        },
        name: 'forces a hard link over an existing entry',
        tool: 'ln',
      },
      {
        expect: { },
        input: {
          destination: 'rel',
          relative: true,
          sources: ['alpha'],
          symbolic: true,
        },
        name: 'creates a relative symbolic link',
        tool: 'ln',
      },
      {
        expect: { },
        input: {
          mode: '600',
          noDereference: true,
          paths: ['alpha'],
        },
        name: 'changes a regular file mode without following',
        tool: 'chmod',
      },
      {
        expect: 'unsupported',
        input: {
          mode: '600',
          noDereference: true,
          paths: ['link'],
        },
        name: 'rejects no-follow chmod on a symlink',
        tool: 'chmod',
      },
      {
        expect: { },
        input: {
          mode: '600',
          paths: ['alpha'],
          silent: true,
        },
        name: 'changes modes silently',
        tool: 'chmod',
      },
      {
        expect: { },
        input: {
          changes: true,
          mode: '600',
          paths: ['alpha'],
        },
        name: 'reports changed modes',
        tool: 'chmod',
      },
      {
        expect: { },
        input: {
          changes: true,
          mode: '644',
          paths: ['alpha'],
        },
        name: 'leaves an unchanged mode alone',
        tool: 'chmod',
      },
      {
        expect: { },
        input: {
          mode: '600',
          paths: ['alpha'],
          recursive: true,
        },
        name: 'changes modes recursively',
        tool: 'chmod',
      },
    ],
  ],
];

const HOOKS: unknown = {
  before: [{ entries: { hard: { hardlink: 'alpha' } } }],
  setup: [
    {
      entries: {
        alpha: 'a',
        bravo: 'b',
        dest: null,
        link: { symlink: 'alpha' },
      },
    },
  ],
};

export const LINK_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
