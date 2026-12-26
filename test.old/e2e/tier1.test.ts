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
import { fixtureSuite, stateExpect } from '../fixture-values.js';
import { defineDecodedSuite } from './misc-options.js';
import { NUMBER_416 } from '../numbers.js';
import { withProperty } from '../values.js';

const Q1: unknown = fixtureSuite('cp and mv', [
  {
    expect: stateExpect({
      before: ZERO,
      check: ZERO,
      file: { content: 'alpha', path: 'b.txt' },
    }),
    input: {
      destination: 'b.txt',
      preserve: true,
      sources: ['a.txt'],
    },
    name: 'copies files and directories, preserving mode',
    tool: 'cp',
  },
  {
    expect: stateExpect({ before: ONE, file: { content: 'x', path: 'copy/sub/file' } }),
    input: {
      destination: 'copy',
      recursive: true,
      sources: ['dir'],
    },
    name: 'copies directories recursively',
    tool: 'cp',
  },
  {
    expect: stateExpect({
      before: TWO,
      exists: [{ path: 'dest/alpha', value: true }, { path: 'dest/bravo', value: true }],
    }),
    input: { destination: 'dest', sources: ['alpha', 'bravo'] },
    name: 'copies multiple sources into a directory',
    tool: 'cp',
  },
  {
    expect: stateExpect({ before: THREE, error: 'not-file' }),
    input: { destination: 'x', sources: ['dir'] },
    name: 'rejects directory copies without recursion and self-copy',
    tool: 'cp',
  },
  {
    expect: stateExpect({ before: FOUR, error: 'invalid' }),
    input: {
      destination: 'dir/inner',
      recursive: true,
      sources: ['dir'],
    },
    name: 'rejects a recursive copy into itself',
    tool: 'cp',
  },
  {
    expect: stateExpect({ before: FIVE, file: { content: 'old', path: 'beta' } }),
    input: {
      destination: 'beta',
      noClobber: true,
      sources: ['alpha'],
    },
    name: 'honors noClobber and archive symlinks',
    tool: 'cp',
  },
  {
    expect: stateExpect({ before: SIX, check: ONE }),
    input: {
      archive: true,
      destination: 'link-copy',
      sources: ['link'],
    },
    name: 'preserves symlinks in archive copies',
    tool: 'cp',
  },
  {
    expect: stateExpect({
      before: SEVEN,
      exists: [{ path: 'alpha', value: false }],
      file: { content: 'alpha', path: 'beta' },
    }),
    input: { destination: 'beta', sources: ['alpha'] },
    name: 'moves files and directories, including multiple sources',
    tool: 'mv',
  },
  {
    expect: stateExpect({
      before: EIGHT,
      exists: [{ path: 'dest/bravo', value: true }, { path: 'dest/charlie', value: true }],
    }),
    input: { destination: 'dest', sources: ['bravo', 'charlie'] },
    name: 'moves multiple sources into a directory',
    tool: 'mv',
  },
  {
    expect: stateExpect({ before: NINE, exists: [{ path: 'renamed', value: true }] }),
    input: { destination: 'renamed', sources: ['dir'] },
    name: 'renames a directory',
    tool: 'mv',
  },
  {
    expect: 'outside',
    input: { destination: 'x', sources: ['.'] },
    name: 'refuses moving the sandbox root',
    tool: 'mv',
  },
]);

const HOOKS: unknown = {
  before: [
    [
      {
        entries: {
          ...withProperty('a.txt', 'alpha'),
        },
      },
      {
        chmod: {
          ...withProperty('a.txt', NUMBER_416),
        },
      },
    ],
    {
      entries: {
        ...withProperty('dir', null),
        ...withProperty('dir/sub', null),
        ...withProperty('dir/sub/file', 'x'),
      },
    },
    {
      entries: {
        alpha: 'a',
        bravo: 'b',
        dest: null,
      },
    },
    { entries: { dir: null } },
    { entries: { dir: null } },
    { entries: { alpha: 'new', beta: 'old' } },
    { outsideLink: 'link' },
    { entries: { alpha: 'alpha' } },
    {
      entries: {
        bravo: 'b',
        charlie: 'c',
        dest: null,
      },
    },
    { entries: { dir: null } },
  ],
  check: [{ mode: ['b.txt', NUMBER_416] }, { symlink: 'link-copy' }],
};

defineDecodedSuite(Q1, HOOKS);
