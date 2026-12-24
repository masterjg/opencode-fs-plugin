import {
  FIVE,
  FOUR,
  ONE,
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
      stdoutMatches: withProperty('$regexp', ['^2cf24dba', 'u']),
    }),
    input: { files: ['alpha'] },
    name: 'hashes files, multiple files and stdin',
    tool: 'hash',
  },
  {
    expect: stateExpect({ before: ONE, stdoutContains: 'MD5 (alpha) =' }),
    input: {
      algorithm: 'md5',
      files: ['alpha'],
      tag: true,
    },
    name: 'tags an md5 hash',
    tool: 'hash',
  },
  {
    expect: { stdin: 'hello', stdoutContains: ' -' },
    input: { algorithm: 'sha1' },
    name: 'hashes stdin when no files are given',
    tool: 'hash',
  },
  {
    expect: 'invalid',
    input: { },
    name: 'rejects a request without files or stdin',
    tool: 'hash',
  },
  {
    expect: stateExpect({ before: TWO, stdoutContains: 'dir' }),
    input: {
      human: true,
      paths: ['dir'],
      summarize: true,
    },
    name: 'reports disk usage and filesystem space',
    tool: 'du',
  },
  {
    expect: stateExpect({ before: THREE, stdoutContains: 'total' }),
    input: {
      all: true,
      paths: ['dir'],
      total: true,
    },
    name: 'summarizes all entries with a total',
    tool: 'du',
  },
  {
    expect: { stdoutContains: 'Filesystem' },
    input: { human: true, printType: true },
    name: 'reports filesystem headers',
    tool: 'df',
  },
  {
    expect: { stdoutContains: 'Inodes' },
    input: { inodes: true },
    name: 'reports inode usage',
    tool: 'df',
  },
  {
    expect: stateExpect({ before: FOUR, check: ZERO }),
    input: { paths: ['dir'], summarize: true },
    name: 'reports allocated blocks consistently for files and directories',
    tool: 'du',
  },
  {
    expect: stateExpect({ before: FIVE, check: ONE }),
    input: {
      human: true,
      paths: ['dir'],
      summarize: true,
    },
    name: 'reports allocated blocks in human units',
    tool: 'du',
  },
];

const ALPHA_FILE = { entries: { alpha: 'hello' } };
const BASIC_TREE = {
  entries: {
    ...withProperty('dir', null),
    ...withProperty('dir/a', '12345'),
    ...withProperty('dir/b', '12345'),
  },
};
const HARDLINK_TREE = {
  entries: {
    ...withProperty('dir', null),
    ...withProperty('dir/a', '12345'),
    ...withProperty('dir/hard', { hardlink: 'dir/a' }),
  },
};

const HOOKS: unknown = {
  before: [
    ALPHA_FILE,
    ALPHA_FILE,
    BASIC_TREE,
    BASIC_TREE,
    HARDLINK_TREE,
    HARDLINK_TREE,
  ],
  check: [{ du: 'blocks' }, { du: 'human' }],
  title: 'hash, du and df',
};

defineDecodedCases(Q1, HOOKS);
