import {
  FIVE,
  FOUR,
  ONE,
  SEVEN,
  SIX,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { fixtureSuite, stateExpect } from '../fixture-values.js';
import { defineDecodedSuite } from './misc-options.js';
import { OCTAL_700 } from '../../src/core/numbers-base.js';
import { withProperty } from '../values.js';

const Q1: unknown = fixtureSuite('directory tool cases', [
  {
    expect: { exists: [{ path: 'one', value: true }] },
    input: { path: 'one' },
    name: 'mkdir creates a directory and defaults to non-recursive',
    tool: 'mkdir',
  },
  {
    expect: 'not-found',
    input: { path: 'a/b' },
    name: 'mkdir refuses missing parents without parents: true',
    tool: 'mkdir',
  },
  {
    expect: stateExpect({ check: ZERO, stdoutContains: 'Directory created' }),
    input: {
      mode: '700',
      parents: true,
      path: 'a/b',
      verbose: true,
    },
    name: 'mkdir creates parents, applies mode and reports verbose output',
    tool: 'mkdir',
  },
  {
    expect: stateExpect({ before: ZERO, metadata: { created: false } }),
    input: { parents: true, path: 'one' },
    name: 'mkdir treats existing directories as a no-op with parents',
    tool: 'mkdir',
  },
  {
    expect: stateExpect({ before: ONE, error: 'exists' }),
    input: { path: 'file' },
    name: 'mkdir rejects existing files',
    tool: 'mkdir',
  },
  {
    expect: stateExpect({ before: TWO, error: 'exists' }),
    input: { path: 'dir' },
    name: 'mkdir rejects existing directories without parents',
    tool: 'mkdir',
  },
  {
    expect: stateExpect({ check: ONE }),
    input: { path: 'one' },
    name: 'mkdir asks for permission before creating',
    tool: 'mkdir',
  },
  {
    expect: stateExpect({
      before: THREE,
      exists: [{ path: 'empty', value: false }],
      stdoutContains: 'Directory removed',
    }),
    input: { paths: ['empty'], verbose: true },
    name: 'rmdir removes empty directories and reports verbose output',
    tool: 'rmdir',
  },
  {
    expect: stateExpect({ before: FOUR, error: 'not-directory' }),
    input: { paths: ['file'] },
    name: 'rmdir rejects files',
    tool: 'rmdir',
  },
  {
    expect: stateExpect({ before: FIVE, error: 'not-directory' }),
    input: { paths: ['link'] },
    name: 'rmdir rejects symlinks',
    tool: 'rmdir',
  },
  {
    expect: stateExpect({ before: SIX, error: 'not-empty' }),
    input: { paths: ['full'] },
    name: 'rmdir rejects non-empty directories',
    tool: 'rmdir',
  },
  {
    expect: stateExpect({ before: SEVEN, metadata: { removed: [] } }),
    input: { ignoreNonEmpty: true, paths: ['full'] },
    name: 'rmdir ignores non-empty directories when asked',
    tool: 'rmdir',
  },
]);

const HOOKS: unknown = {
  before: [
    { entries: { one: null } },
    { entries: { file: 'x' } },
    { entries: { dir: null } },
    { entries: { empty: null } },
    { entries: { file: 'x' } },
    { entries: { file: 'x', link: { absoluteSymlink: 'file' } } },
    {
      entries: {
        ...withProperty('full', null),
        ...withProperty('full/file', 'x'),
      },
    },
    {
      entries: {
        ...withProperty('full', null),
        ...withProperty('full/file', 'x'),
      },
    },
  ],
  check: [{ mode: ['a/b', OCTAL_700] }, { request: ['fs_mkdir', ['one']] }],
};

defineDecodedSuite(Q1, HOOKS);
