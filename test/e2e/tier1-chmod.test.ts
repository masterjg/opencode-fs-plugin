import { fixtureSuite, stateExpect } from '../fixture-values.js';
import {
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { OCTAL_600, OCTAL_755 } from '../../src/core/numbers-base.js';
import { defineDecodedSuite } from './misc-options.js';
import { withProperty } from '../values.js';

const Q1: unknown = fixtureSuite('chmod', [
  {
    expect: stateExpect({ before: ZERO, check: ZERO }),
    input: {
      changes: true,
      mode: '600',
      paths: ['alpha'],
    },
    name: 'changes modes recursively and by reference',
    tool: 'chmod',
  },
  {
    expect: stateExpect({ before: ONE, check: ONE }),
    input: {
      mode: 'u=rwx,go=rx',
      paths: ['dir'],
      recursive: true,
      verbose: true,
    },
    name: 'changes modes recursively',
    tool: 'chmod',
  },
  {
    expect: stateExpect({ before: TWO, error: 'invalid' }),
    input: { paths: ['alpha'] },
    name: 'rejects a change without a mode or reference',
    tool: 'chmod',
  },
  {
    expect: stateExpect({ before: THREE, error: 'invalid' }),
    input: { mode: 'bad', paths: ['alpha'] },
    name: 'rejects an invalid mode',
    tool: 'chmod',
  },
  {
    expect: stateExpect({ before: FOUR, check: TWO }),
    input: { paths: ['dir/b'], reference: 'alpha' },
    name: 'changes modes by reference',
    tool: 'chmod',
  },
]);

const HOOKS: unknown = {
  before: [
    { entries: { alpha: 'x' } },
    {
      entries: {
        ...withProperty('dir', null),
        ...withProperty('dir/b', 'x'),
      },
    },
    { entries: { alpha: 'x' } },
    { entries: { alpha: 'x' } },
    [
      {
        entries: {
          ...withProperty('alpha', 'x'),
          ...withProperty('dir', null),
          ...withProperty('dir/b', 'x'),
        },
      },
      { chmod: { alpha: OCTAL_600 } },
    ],
  ],
  check: [
    { mode: ['alpha', OCTAL_600] },
    { mode: ['dir/b', OCTAL_755] },
    { mode: ['dir/b', OCTAL_600] },
  ],
};

defineDecodedSuite(Q1, HOOKS);
