import { hookSetup, stateExpect } from '../fixture-values.js';
import {
  NUMBER_10000,
  ONE,
  ZERO,
} from '../../src/core/numbers.js';
import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: unknown = [
  [
    'cp and mv cover verbose, noClobber, update and errors',
    hookSetup(ZERO),
    [
      {
        expect: { stdoutContains: '->' },
        input: {
          destination: 'charlie',
          sources: ['alpha'],
          verbose: true,
        },
        name: 'cp reports verbose copies',
        tool: 'cp',
      },
      {
        expect: 'not-directory',
        input: { destination: 'missing', sources: ['alpha', 'bravo'] },
        name: 'cp requires a destination directory for multiple sources',
        tool: 'cp',
      },
      {
        expect: 'invalid',
        input: { destination: 'alpha', sources: ['alpha'] },
        name: 'cp rejects copying a file onto itself',
        tool: 'cp',
      },
      {
        expect: { stdoutContains: '->' },
        input: {
          destination: 'delta',
          sources: ['alpha'],
          verbose: true,
        },
        name: 'mv reports verbose moves',
        tool: 'mv',
      },
      {
        expect: { exists: [{ path: 'echo', value: true }] },
        input: {
          destination: 'foxtrot',
          noClobber: true,
          sources: ['echo'],
        },
        name: 'mv keeps both files with noClobber',
        tool: 'mv',
      },
      {
        expect: 'not-directory',
        input: { destination: 'missing-dest', sources: ['echo', 'foxtrot'] },
        name: 'mv requires a destination directory for multiple sources',
        tool: 'mv',
      },
      {
        expect: stateExpect({ before: ZERO, exists: [{ path: 'delta', value: true }] }),
        input: {
          destination: 'new',
          sources: ['delta'],
          update: true,
        },
        name: 'mv skips older sources with update',
        tool: 'mv',
      },
      {
        expect: stateExpect({ before: ONE, error: 'invalid' }),
        input: { destination: 'delta', sources: ['delta'] },
        name: 'rejects moving a file onto itself',
        tool: 'mv',
      },
    ],
  ],
];

const HOOKS: unknown = {
  before: [
    { entries: { delta: 'd', new: 'new' }, future: { new: NUMBER_10000 } },
    { entries: { delta: 'd' } },
  ],
  setup: [
    {
      entries: {
        alpha: 'a',
        bravo: 'b',
        echo: 'e',
        foxtrot: 'f',
      },
    },
  ],
};

export const COPY_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
