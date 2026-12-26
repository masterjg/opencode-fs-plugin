import {
  EIGHT,
  FIVE,
  FOUR,
  NINE,
  ONE,
  SEVEN,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import { defineDecodedSuite } from './misc-options.js';
import { NUMBER_1577836800000 } from '../numbers.js';
import { withProperty } from '../values.js';

const Q1: unknown = fixtureSuite('find', [
  {
    expect: stateExpect({ before: ZERO, stdoutContains: 'a.txt' }),
    input: { name: '*.txt', paths: ['dir'] },
    name: 'finds by name, type, size, time, depth, perm and newer',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: ONE, stdoutContains: 'dir/sub' }),
    input: { paths: ['dir'], type: 'd' },
    name: 'finds directories by type',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: TWO, stdoutContains: 'a.txt' }),
    input: { paths: ['dir'], size: '+1' },
    name: 'finds by size',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: THREE, stdoutContains: 'a.txt' }),
    input: { mtime: '+1', paths: ['dir'] },
    name: 'finds by modification time',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: FOUR, check: ZERO }),
    input: { maxDepth: hookValue(ZERO), paths: ['dir'] },
    name: 'respects maxDepth',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: FIVE, stdoutContains: 'a.txt' }),
    input: { paths: ['dir'], perm: '644' },
    name: 'finds by permission bits',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: SIX, stdoutContains: 'b.log' }),
    input: { newer: 'dir/a.txt', paths: ['dir'] },
    name: 'finds entries newer than a file',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: SEVEN, stdoutContains: '\u0000' }),
    input: {
      name: '*.txt',
      paths: ['dir'],
      print0: true,
    },
    name: 'separates results with NUL bytes',
    tool: 'find',
  },
  {
    expect: stateExpect({ before: EIGHT, stdoutContains: 'sub' }),
    input: { empty: true, paths: ['dir'] },
    name: 'finds empty files and directories',
    tool: 'find',
  },
]);

const FIND_TREE: unknown = {
  entries: {
    ...withProperty('dir', null),
    ...withProperty('dir/a.txt', '12345'),
    ...withProperty('dir/b.log', 'x'),
    ...withProperty('dir/sub', null),
  },
  utimes: {
    ...withProperty('dir/a.txt', NUMBER_1577836800000),
  },
};

const HOOKS: unknown = {
  before: Array.from({ length: NINE }, (): unknown => FIND_TREE),
  check: [{ lacks: 'a.txt' }],
  values: [ZERO],
};

defineDecodedSuite(Q1, HOOKS);
