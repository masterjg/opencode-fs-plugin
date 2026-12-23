import {
  defineToolCases,
  toolCase,
  type ToolCase,
} from '../cases.js';
import {
  duAllocated,
  fixture,
} from './tier1-support-fixtures.js';
import {
  namedKey100,
  namedKey103,
  namedKey98,
} from '../named-keys.js';
import { setup, text } from './tier1-support-case.js';
import { dfTool } from '../../src/tools/df.js';
import { duTool } from '../../src/tools/du.js';
import { expect } from 'vitest';
import { hashTool } from '../../src/tools/hash.js';
import { humanSize } from '../../src/core/format.js';
import { magic1024 } from '../magic-numbers.js';

const HASH_CASES: readonly ToolCase[] = Object.freeze([
  toolCase(
    'hashes files, multiple files and stdin',
    hashTool,
    { files: ['alpha'] },
    { before: async ({ root }): Promise<void> => await fixture(root, { alpha: 'hello' }), stdoutMatches: /^2cf24dba/u },
  ),
  toolCase(
    'tags an md5 hash',
    hashTool,
    {
      algorithm: 'md5',
      files: ['alpha'],
      tag: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { alpha: 'hello' }),
      stdoutContains: 'MD5 (alpha) =',
    },
  ),
  toolCase(
    'hashes stdin when no files are given',
    hashTool,
    { algorithm: 'sha1' },
    { stdin: 'hello', stdoutContains: ' -' },
  ),
  toolCase(
    'rejects a request without files or stdin',
    hashTool,
    {},
    'invalid',
  ),
  toolCase(
    'reports disk usage and filesystem space',
    duTool,
    {
      human: true,
      paths: ['dir'],
      summarize: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, {
        dir: null,
        [namedKey98]: '12345',
        [namedKey100]: '12345',
      }),
      stdoutContains: 'dir',
    },
  ),
  toolCase(
    'summarizes all entries with a total',
    duTool,
    {
      all: true,
      paths: ['dir'],
      total: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, {
        dir: null,
        [namedKey98]: '12345',
        [namedKey100]: '12345',
      }),
      stdoutContains: 'total',
    },
  ),
  toolCase(
    'reports filesystem headers',
    dfTool,
    { human: true, printType: true },
    { stdoutContains: 'Filesystem' },
  ),
  toolCase(
    'reports inode usage',
    dfTool,
    { inodes: true },
    { stdoutContains: 'Inodes' },
  ),
  toolCase(
    'reports allocated blocks consistently for files and directories',
    duTool,
    { paths: ['dir'], summarize: true },
    {
      before: async ({ root }): Promise<void> => await fixture(root, {
        dir: null,
        [namedKey98]: '12345',
        [namedKey103]: { hardlink: 'dir/a' },
      }),
      check: async (result, { root }): Promise<void> => {
        expect(text(result)).toBe(`${Math.ceil(await duAllocated(root) / magic1024)}\tdir\n`);
      },
    },
  ),
  toolCase(
    'reports allocated blocks in human units',
    duTool,
    {
      human: true,
      paths: ['dir'],
      summarize: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, {
        dir: null,
        [namedKey98]: '12345',
        [namedKey103]: { hardlink: 'dir/a' },
      }),
      check: async (result, { root }): Promise<void> => {
        expect(text(result)).toBe(`${humanSize(await duAllocated(root))}\tdir\n`);
      },
    },
  ),
]);
defineToolCases(
  'hash, du and df',
  setup,
  HASH_CASES,
);
