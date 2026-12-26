import {
  hookSetup,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { registerOptionTables } from './misc-options.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  [
    'grep covers include/exclude, binary, max-count and errors',
    hookSetup(ZERO),
    [
      {
        expect: stateExpect({ check: ZERO }),
        input: {
          include: ['*.txt'],
          paths: ['dir'],
          pattern: 'hit',
          recursive: true,
        },
        name: 'includes only matching names',
        tool: 'grep',
      },
      {
        expect: { stdoutEquals: '' },
        input: {
          include: ['*.txt'],
          paths: ['dir/b.log'],
          pattern: 'hit',
        },
        name: 'skips a file outside the include list',
        tool: 'grep',
      },
      {
        expect: stateExpect({ check: ONE }),
        input: {
          exclude: ['*.log'],
          paths: ['dir'],
          pattern: 'hit',
          recursive: true,
        },
        name: 'excludes matching names',
        tool: 'grep',
      },
      {
        expect: { stdoutContains: '1' },
        input: {
          count: true,
          maxCount: hookValue(ZERO),
          paths: ['dir/a.txt'],
          pattern: 'hit',
        },
        name: 'limits counted matches',
        tool: 'grep',
      },
      {
        expect: { stdoutContains: 'Binary file' },
        input: { paths: ['bin'], pattern: 'hit' },
        name: 'reports binary files',
        tool: 'grep',
      },
      {
        expect: { stdoutContains: '-' },
        input: {
          before: hookValue(ZERO),
          lineNumbers: true,
          paths: ['dir/context.txt'],
          pattern: 'hit',
        },
        name: 'shows leading context',
        tool: 'grep',
      },
      {
        expect: { stdoutContains: 'three' },
        input: {
          after: hookValue(ZERO),
          paths: ['dir/context.txt'],
          pattern: 'hit',
        },
        name: 'shows trailing context',
        tool: 'grep',
      },
      {
        expect: 'not-file',
        input: { paths: ['dir'], pattern: 'hit' },
        name: 'rejects a directory without recursive',
        tool: 'grep',
      },
      {
        expect: { },
        input: {
          noMessages: true,
          paths: ['missing'],
          pattern: 'hit',
        },
        name: 'suppresses missing path messages',
        tool: 'grep',
      },
    ],
  ],
];

const HOOKS: unknown = {
  check: [{ hasLacks: ['a.txt', 'b.log'] }, { lacks: 'b.log' }],
  setup: [
    {
      entries: {
        ...withProperty('bin', '\u0000\u0001hit'),
        ...withProperty('dir/a.txt', 'hit\nhit\n'),
        ...withProperty('dir/b.log', 'hit\n'),
        ...withProperty('dir/context.txt', 'one\nhit\nthree\n'),
      },
    },
  ],
  values: [ONE],
};

registerOptionTables(Q1, HOOKS);
