import {
  FIVE,
  FOUR,
  ONE,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { fixtureSuite, stateExpect } from '../fixture-values.js';
import { defineDecodedSuite } from './misc-options.js';
import { withProperty } from '../values.js';

const Q1: unknown = fixtureSuite('directory removal tool cases', [
  {
    expect: stateExpect({
      before: ZERO,
      exists: [{ path: 'a', value: false }],
      metadata: {
        removed: [
          'a/b/c',
          'a/b',
          'a',
        ],
      },
    }),
    input: { parents: true, paths: ['a/b/c'] },
    name: 'rmdir removes parents up to the sandbox root',
    tool: 'rmdir',
  },
  {
    expect: stateExpect({ before: ONE, metadata: { removed: ['a/b'] } }),
    input: { parents: true, paths: ['a/b'] },
    name: 'rmdir stops parent removal at a non-empty parent',
    tool: 'rmdir',
  },
  {
    expect: stateExpect({
      before: TWO,
      exists: [
        { path: 'file', value: false },
        { path: 'link', value: false },
        { path: 'target', value: true },
      ],
    }),
    input: { paths: ['file', 'link'], verbose: true },
    name: 'rm removes files and symlinks without touching link targets',
    tool: 'rm',
  },
  {
    expect: stateExpect({ before: THREE, error: 'not-file' }),
    input: { paths: ['dir'] },
    name: 'rm requires recursion for directories',
    tool: 'rm',
  },
  {
    expect: stateExpect({ before: FOUR, exists: [{ path: 'dir', value: false }] }),
    input: { dir: true, paths: ['dir'] },
    name: 'rm removes empty directories with dir',
    tool: 'rm',
  },
  {
    expect: stateExpect({ before: FIVE, exists: [{ path: 'tree', value: false }] }),
    input: { paths: ['tree'], recursive: true },
    name: 'rm removes directory trees recursively',
    tool: 'rm',
  },
  {
    expect: { metadata: { removed: [] } },
    input: { force: true, paths: ['missing'] },
    name: 'rm ignores missing paths with force',
    tool: 'rm',
  },
  {
    expect: stateExpect({
      before: SIX,
      exists: [{ path: 'file', value: false }],
      stdoutEquals: '',
    }),
    input: { paths: ['file'], verbose: false },
    name: 'rm suppresses verbose output',
    tool: 'rm',
  },
  {
    expect: 'not-found',
    input: { paths: ['missing'] },
    name: 'rm reports missing paths without force',
    tool: 'rm',
  },
  {
    expect: 'outside',
    input: {
      force: true,
      paths: ['.'],
      recursive: true,
    },
    name: 'rm blocks the sandbox root even with force',
    tool: 'rm',
  },
]);

const HOOKS: unknown = {
  before: [
    {
      entries: {
        ...withProperty('a/b/c', null),
      },
    },
    {
      entries: {
        ...withProperty('a/b', null),
        ...withProperty('a/keep', 'x'),
      },
    },
    {
      entries: {
        file: 'x',
        link: { absoluteSymlink: 'target' },
        target: 'x',
      },
    },
    { entries: { dir: null } },
    { entries: { dir: null } },
    {
      entries: {
        ...withProperty('tree/nested', null),
        ...withProperty('tree/nested/file', 'x'),
      },
    },
    { entries: { file: 'x' } },
  ],
};

defineDecodedSuite(Q1, HOOKS);
