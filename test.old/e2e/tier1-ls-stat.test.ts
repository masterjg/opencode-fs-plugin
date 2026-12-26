import {
  FIVE,
  FOUR,
  HUNDRED,
  ONE,
  SEVEN,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { defineDecodedCases } from './misc-options.js';
import { stateExpect } from '../fixture-values.js';
import { withProperty } from '../values.js';

const Q1: unknown = [
  {
    expect: stateExpect({
      before: ZERO,
      check: ZERO,
      stdoutContains: 'visible',
    }),
    input: { },
    name: 'lists names, hidden entries, long form and recursive output',
    tool: 'ls',
  },
  {
    expect: stateExpect({ before: ONE, check: ONE }),
    input: {
      all: true,
      classify: true,
      human: true,
      long: true,
    },
    name: 'lists hidden, long and classified entries',
    tool: 'ls',
  },
  {
    expect: stateExpect({ before: TWO, stdoutContains: 'child' }),
    input: { recursive: true },
    name: 'lists recursively',
    tool: 'ls',
  },
  {
    expect: stateExpect({ before: THREE, check: TWO }),
    input: {
      inode: true,
      onePerLine: true,
      reverse: true,
      sortBy: 'size',
    },
    name: 'supports directory, inode, sort and one-per-line options',
    tool: 'ls',
  },
  {
    expect: stateExpect({ before: FOUR, stdoutContains: 'big' }),
    input: { long: true, paths: ['big'] },
    name: 'lists a single file in long form',
    tool: 'ls',
  },
  {
    expect: stateExpect({ before: FIVE, check: THREE }),
    input: { paths: ['alpha'] },
    name: 'formats default and custom stat output',
    tool: 'stat',
  },
  {
    expect: stateExpect({ before: SIX, check: FOUR }),
    input: { format: '%n|%s|%F|%a|%U|%G|%i|%h|%x|%X|%y|%Y|%z|%Z|%t|%T|%L|%%|%n|%t|%\\', paths: ['alpha'] },
    name: 'expands a custom stat format',
    tool: 'stat',
  },
  {
    expect: stateExpect({ before: SEVEN, stdoutContains: 'Block size' }),
    input: { filesystem: true, paths: ['alpha'] },
    name: 'reports filesystem information',
    tool: 'stat',
  },
  {
    expect: { stdoutContains: '.' },
    input: {
      directory: true,
      long: true,
      paths: ['.'],
    },
    name: 'lists a directory entry itself',
    tool: 'ls',
  },
];

const VISIBLE_TREE = {
  entries: {
    ...withProperty('.hidden', 'x'),
    ...withProperty('sub/child', 'x'),
    ...withProperty('sub', null),
    ...withProperty('visible', 'x'),
  },
};
const ALPHA = { entries: { alpha: 'hello' } };

const HOOKS: unknown = {
  before: [
    VISIBLE_TREE,
    VISIBLE_TREE,
    VISIBLE_TREE,
    { entries: { big: { buffer: HUNDRED }, small: 'x' } },
    { entries: { big: { buffer: HUNDRED } } },
    ALPHA,
    ALPHA,
    ALPHA,
  ],
  check: [
    { lacks: '.hidden' },
    {
      markers: [
        'total',
        '.hidden',
        'sub/',
      ],
    },
    { lineHas: [ZERO, 'big'] },
    { markers: ['regular file', 'Size: 5'] },
    { markers: ['alpha|5|regular file', '%'] },
  ],
  title: 'ls and stat',
};

defineDecodedCases(Q1, HOOKS);
