import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import {
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { defineDecodedSuite } from './misc-options.js';
import { withProperty } from '../values.js';

const Q1: unknown = fixtureSuite('find actions', [
  {
    expect: stateExpect({
      check: ZERO,
      exists: [
        { path: 'dir/a.txt', value: false },
        { path: 'dir/sub/nested.txt', value: false },
        { path: 'dir/c.log', value: true },
      ],
      metadata: { action: 'delete', found: hookValue(ZERO) },
    }),
    input: {
      action: 'delete',
      name: '*.txt',
      paths: ['dir'],
    },
    name: 'deletes matching files and asserts fs_rm',
    tool: 'find',
  },
  {
    expect: {
      exists: [{ path: 'dir/sub', value: false }],
      metadata: { action: 'delete', found: hookValue(ONE) },
    },
    input: {
      action: 'delete',
      name: 'sub',
      paths: ['dir'],
      recursive: true,
    },
    name: 'deletes a matched directory recursively',
    tool: 'find',
  },
  {
    expect: stateExpect({
      check: ONE,
      exists: [{ path: 'dir', value: true }],
      metadata: { action: 'delete' },
    }),
    input: {
      action: 'delete',
      paths: ['dir'],
      recursive: true,
    },
    name: 'never deletes the starting directory itself',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: ZERO, exists: [{ path: 'single.txt', value: false }] }),
    input: {
      action: 'delete',
      name: 'single.txt',
      paths: ['single.txt'],
    },
    name: 'can delete a starting file',
    tool: 'find',
  },
  {
    expect: {
      metadata: {
        action: 'delete',
        found: hookValue(TWO),
        removed: [],
      },
    },
    input: {
      action: 'delete',
      name: 'none',
      paths: ['dir'],
    },
    name: 'returns empty success when nothing matches: delete',
    tool: 'find',
  },
  {
    expect: {
      metadata: {
        action: 'trash',
        found: hookValue(TWO),
        trashed: [],
      },
    },
    input: {
      action: 'trash',
      name: 'none',
      paths: ['dir'],
    },
    name: 'returns empty success when nothing matches: trash',
    tool: 'find',
  },
  {
    expect: 'invalid',
    input: {
      action: 'delete',
      paths: ['dir'],
      printf: '%p\n',
    },
    name: 'rejects incompatible action combinations: delete with printf',
    tool: 'find',
  },
  {
    expect: 'invalid',
    input: {
      action: 'delete',
      paths: ['dir'],
      print0: true,
    },
    name: 'rejects incompatible action combinations: delete with print0',
    tool: 'find',
  },
  {
    expect: 'invalid',
    input: { paths: ['dir'], recursive: true },
    name: 'rejects incompatible action combinations: recursive without an action',
    tool: 'find',
  },
  {
    expect: stateExpect({
      before: ONE,
      check: TWO,
      exists: [{ path: 'dir/a.txt', value: false }],
      metadata: { action: 'trash', found: hookValue(ONE) },
    }),
    input: {
      action: 'trash',
      name: 'a.txt',
      paths: ['dir'],
    },
    name: 'trashes matching files and asserts fs_trash',
    tool: 'find',
  },
]);

const HOOKS: unknown = {
  before: [
    {
      entries: {
        ...withProperty('single.txt', 'one\n'),
      },
    },
    { dataHome: true },
  ],
  check: [
    {
      actionList: {
        action: 'fs_rm',
        field: 'removed',
        names: [
          'a.txt',
          'b.txt',
          'nested.txt',
        ],
      },
    },
    { emptyDir: 'dir' },
    {
      trashList: {
        action: 'fs_trash',
        field: 'trashed',
        names: ['a.txt'],
      },
    },
  ],
  setup: [
    {
      entries: {
        ...withProperty('dir', null),
        ...withProperty('dir/sub', null),
        ...withProperty('dir/a.txt', 'a\n'),
        ...withProperty('dir/b.txt', 'b\n'),
        ...withProperty('dir/c.log', 'c\n'),
        ...withProperty('dir/sub/nested.txt', 'nested\n'),
      },
    },
  ],
  values: [
    THREE,
    ONE,
    ZERO,
  ],
};

defineDecodedSuite(Q1, HOOKS);
