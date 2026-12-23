import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
  type ToolCase,
} from '../cases.js';
import {
  duAllocated,
  findTree,
  fixture,
  LS_FIXTURE,
  modeBits,
  referenceFixture,
} from './tier1-support-fixtures.js';
import {
  magic0,
  magic0o600,
  magic0o640,
  magic0o755,
  magic10,
  magic100,
  magic1024,
  magic2,
  magic3,
  magic5,
} from '../magic-numbers.js';
import { makeSandbox, type RunSpecResult } from '../helpers.js';
import {
  namedKey100,
  namedKey103,
  namedKey105,
  namedKey110,
  namedKey70,
  namedKey98,
} from '../named-keys.js';
import { chmodTool } from '../../src/tools/chmod.js';
import { cpTool } from '../../src/tools/cp.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { dfTool } from '../../src/tools/df.js';
import { duTool } from '../../src/tools/du.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import { hashTool } from '../../src/tools/hash.js';
import { humanSize } from '../../src/core/format.js';
import { lnTool } from '../../src/tools/ln.js';
import { lsTool } from '../../src/tools/ls.js';
import { mvTool } from '../../src/tools/mv.js';
import { readlinkTool } from '../../src/tools/readlink.js';
import { runtimeRoots } from '../setup-runtime.js';
import { statTool } from '../../src/tools/stat.js';
import { touchTool } from '../../src/tools/touch.js';
import { truncateTool } from '../../src/tools/truncate.js';

/**
 * Creates the sandbox root for one case.
 *
 * @returns The fixture context.
 */
const setup = async function setup(): Promise<CaseContext> {
  return await makeSandbox('fs-tier1-');
};

/**
 * Returns the tool stdout text.
 *
 * @param result - Run result.
 * @returns The stdout text.
 */
const text = function text(result: DeepReadonly<RunSpecResult<never>>): string {
  return result.result.stdout.toString();
};

defineToolCases('cp and mv', setup, [
  toolCase(
    'copies files and directories, preserving mode',
    cpTool,
    {
      destination: 'b.txt',
      preserve: true,
      sources: ['a.txt'],
    },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
        await fixture(root, { [namedKey70]: 'alpha' });
        await fs.chmod(path.join(root, 'a.txt'), magic0o640);
      },
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect(modeBits((await fs.stat(path.join(root, 'b.txt'))).mode)).toBe(magic0o640);
      },
      file: { content: 'alpha', path: 'b.txt' },
    },
  ),
  toolCase(
    'copies directories recursively',
    cpTool,
    {
      destination: 'copy',
      recursive: true,
      sources: ['dir'],
    },
    {
      before: async ({ root }): Promise<void> =>
        await fixture(root, {
          dir: null,
          [namedKey105]: null,
          [namedKey110]: 'x',
        }),
      file: { content: 'x', path: 'copy/sub/file' },
    },
  ),
  toolCase(
    'copies multiple sources into a directory',
    cpTool,
    { destination: 'dest', sources: ['a', 'b'] },
    {
      before: async ({ root }): Promise<void> =>
        await fixture(root, {
          a: 'a',
          b: 'b',
          dest: null,
        }),
      exists: [
        { path: 'dest/a', value: true },
        { path: 'dest/b', value: true },
      ],
    },
  ),
  toolCase(
    'rejects directory copies without recursion and self-copy',
    cpTool,
    { destination: 'x', sources: ['dir'] },
    { before: async ({ root }): Promise<void> => await fixture(root, { dir: null }), error: 'not-file' },
  ),
  toolCase(
    'rejects a recursive copy into itself',
    cpTool,
    {
      destination: 'dir/inner',
      recursive: true,
      sources: ['dir'],
    },
    { before: async ({ root }): Promise<void> => await fixture(root, { dir: null }), error: 'invalid' },
  ),
  toolCase(
    'honors noClobber and archive symlinks',
    cpTool,
    {
      destination: 'b',
      noClobber: true,
      sources: ['a'],
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { a: 'new', b: 'old' }),
      file: { content: 'old', path: 'b' },
    },
  ),
  toolCase(
    'preserves symlinks in archive copies',
    cpTool,
    {
      archive: true,
      destination: 'link-copy',
      sources: ['link'],
    },
    {
      before: async ({ root }): Promise<void> => {
        const outside: string = `${root}-outside`;
        runtimeRoots().push(outside);
        await fs.mkdir(outside);
        await fs.symlink(outside, path.join(root, 'link'));
      },
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.lstat(path.join(root, 'link-copy'))).isSymbolicLink()).toBe(true);
      },
    },
  ),
  toolCase(
    'moves files and directories, including multiple sources',
    mvTool,
    { destination: 'b', sources: ['a'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { a: 'a' }),
      exists: [{ path: 'a', value: false }],
      file: { content: 'a', path: 'b' },
    },
  ),
  toolCase(
    'moves multiple sources into a directory',
    mvTool,
    { destination: 'dest', sources: ['b', 'c'] },
    {
      before: async ({ root }): Promise<void> =>
        await fixture(root, {
          b: 'b',
          c: 'c',
          dest: null,
        }),
      exists: [
        { path: 'dest/b', value: true },
        { path: 'dest/c', value: true },
      ],
    },
  ),
  toolCase(
    'renames a directory',
    mvTool,
    { destination: 'renamed', sources: ['dir'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { dir: null }),
      exists: [{ path: 'renamed', value: true }],
    },
  ),
  toolCase(
    'refuses moving the sandbox root',
    mvTool,
    { destination: 'x', sources: ['.'] },
    'outside',
  ),
]);

const LS_STAT_CASES: ToolCase[] = [
  toolCase(
    'lists names, hidden entries, long form and recursive output',
    lsTool,
    {},
    {
      before: async ({ root }): Promise<void> => await fixture(root, LS_FIXTURE),
      check: (result): void => expect(text(result)).not.toContain('.hidden'),
      stdoutContains: 'visible',
    },
  ),
  toolCase(
    'lists hidden, long and classified entries',
    lsTool,
    {
      all: true,
      classify: true,
      human: true,
      long: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, LS_FIXTURE),
      check: (result): void => {
        const out: string = text(result);
        expect(out).toContain('total');
        expect(out).toContain('.hidden');
        expect(out).toContain('sub/');
      },
    },
  ),
  toolCase(
    'lists recursively',
    lsTool,
    { recursive: true },
    { before: async ({ root }): Promise<void> => await fixture(root, LS_FIXTURE), stdoutContains: 'child' },
  ),
  toolCase(
    'supports directory, inode, sort and one-per-line options',
    lsTool,
    {
      inode: true,
      onePerLine: true,
      reverse: true,
      sortBy: 'size',
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { big: Buffer.alloc(magic100), small: 'x' }),
      check: (result): void => expect(text(result).split('\n')[magic0]).toContain('big'),
    },
  ),
  toolCase(
    'lists a single file in long form',
    lsTool,
    { long: true, paths: ['big'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { big: Buffer.alloc(magic100) }),
      stdoutContains: 'big',
    },
  ),
  toolCase(
    'formats default and custom stat output',
    statTool,
    { paths: ['a'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { a: 'hello' }),
      check: (result): void => {
        const out: string = text(result);
        expect(out).toContain('regular file');
        expect(out).toContain('Size: 5');
      },
    },
  ),
  toolCase(
    'expands a custom stat format',
    statTool,
    { format: '%n|%s|%F|%a|%U|%G|%i|%h|%x|%X|%y|%Y|%z|%Z|%t|%T|%L|%%|%n|%t|%\\', paths: ['a'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { a: 'hello' }),
      check: (result): void => {
        const out: string = text(result);
        expect(out).toContain('a|5|regular file');
        expect(out).toContain('%');
      },
    },
  ),
  toolCase(
    'reports filesystem information',
    statTool,
    { filesystem: true, paths: ['a'] },
    { before: async ({ root }): Promise<void> => await fixture(root, { a: 'hello' }), stdoutContains: 'Block size' },
  ),
  toolCase(
    'lists a directory entry itself',
    lsTool,
    {
      directory: true,
      long: true,
      paths: ['.'],
    },
    { stdoutContains: '.' },
  ),
];
defineToolCases(
  'ls and stat',
  setup,
  LS_STAT_CASES,
);

const TOUCH_CASES: ToolCase[] = [
  toolCase(
    'creates files and updates times',
    touchTool,
    { date: '2020-01-02T03:04:05Z', paths: ['new'] },
    {
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.stat(path.join(root, 'new'))).mtime.toISOString()).toBe('2020-01-02T03:04:05.000Z');
      },
    },
  ),
  toolCase(
    'updates access time only',
    touchTool,
    { accessOnly: true, paths: ['new'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { new: 'x' }),
      exists: [{ path: 'new', value: true }],
    },
  ),
  toolCase(
    'updates modify time from a reference',
    touchTool,
    {
      modifyOnly: true,
      paths: ['new'],
      reference: 'new',
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { new: 'x' }),
      exists: [{ path: 'new', value: true }],
    },
  ),
  toolCase(
    'does not create a missing file with noCreate',
    touchTool,
    { noCreate: true, paths: ['missing'] },
    { exists: [{ path: 'missing', value: false }] },
  ),
  toolCase(
    'applies a timestamp',
    touchTool,
    { paths: ['new'], timestamp: '200102030405.06' },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { new: 'x' }),
      exists: [{ path: 'new', value: true }],
    },
  ),
  toolCase(
    'rejects an invalid date',
    touchTool,
    { date: 'nope', paths: ['x'] },
    'invalid',
  ),
  toolCase(
    'rejects an invalid timestamp',
    touchTool,
    { paths: ['x'], timestamp: 'bad' },
    'invalid',
  ),
  toolCase(
    'resizes files absolutely, relatively and by reference',
    truncateTool,
    { paths: ['a'], size: '2' },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { a: '12345' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.stat(path.join(root, 'a'))).size).toBe(magic2);
      },
    },
  ),
  toolCase(
    'grows a file relatively',
    truncateTool,
    { paths: ['a'], size: '+3' },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { a: '12' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.stat(path.join(root, 'a'))).size).toBe(magic5);
      },
    },
  ),
  toolCase(
    'shrinks a file relatively',
    truncateTool,
    { paths: ['a'], size: '-2' },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { a: '12345' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.stat(path.join(root, 'a'))).size).toBe(magic3);
      },
    },
  ),
  toolCase(
    'does not create a missing file with noCreate',
    truncateTool,
    {
      noCreate: true,
      paths: ['missing'],
      size: '1',
    },
    { exists: [{ path: 'missing', value: false }] },
  ),
  toolCase(
    'rejects a resize without size or reference',
    truncateTool,
    { paths: ['a'] },
    { before: async ({ root }): Promise<void> => await fixture(root, { a: '12345' }), error: 'invalid' },
  ),
  toolCase(
    'rejects shrinking below zero',
    truncateTool,
    { paths: ['small'], size: '-2' },
    { before: async ({ root }): Promise<void> => await fixture(root, { small: 'x' }), error: 'invalid' },
  ),
  toolCase(
    'resizes from a reference file',
    truncateTool,
    { paths: ['a'], reference: 'ref' },
    {
      before: referenceFixture,
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.stat(path.join(root, 'a'))).size).toBe(magic10);
      },
    },
  ),
];
defineToolCases(
  'touch and truncate',
  setup,
  TOUCH_CASES,
);

defineToolCases('links and chmod', setup, [
  toolCase(
    'creates and reads symbolic and hard links',
    lnTool,
    {
      destination: 'sym',
      sources: ['target'],
      symbolic: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { target: 'x' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.lstat(path.join(root, 'sym'))).isSymbolicLink()).toBe(true);
      },
    },
  ),
  toolCase(
    'reads a symbolic link',
    readlinkTool,
    { paths: ['sym'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { sym: { symlink: 'target' }, target: 'x' }),
      stdoutContains: 'target',
    },
  ),
  toolCase(
    'resolves a canonical symbolic link',
    readlinkTool,
    { mode: 'canonical', paths: ['sym'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { sym: { symlink: 'target' }, target: 'x' }),
      check: (result, { root }): void => expect(text(result)).toContain(path.join(root, 'target')),
    },
  ),
  toolCase(
    'resolves a dangling canonical target',
    readlinkTool,
    { mode: 'canonical', paths: ['dangling'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { dangling: { symlink: 'missing-target' } }),
      check: (result, { root }): void => expect(text(result)).toContain(path.join(root, 'missing-target')),
    },
  ),
  toolCase(
    'rejects a symbolic link cycle',
    readlinkTool,
    { mode: 'canonical', paths: ['cycle1'] },
    {
      before: async ({ root }): Promise<void> =>
        await fixture(root, { cycle1: { symlink: 'cycle2' }, cycle2: { symlink: 'cycle1' } }),
      error: 'io',
    },
  ),
  toolCase(
    'reads an existing target without a newline',
    readlinkTool,
    {
      mode: 'existing',
      noNewline: true,
      paths: ['sym'],
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { sym: { symlink: 'target' }, target: 'x' }),
      check: (result, { root }): void => expect(text(result)).toBe(path.join(root, 'target')),
    },
  ),
  toolCase(
    'reports a missing link target',
    readlinkTool,
    { mode: 'missing', paths: ['nope'] },
    { stdoutContains: 'nope' },
  ),
  toolCase(
    'creates a hard link',
    lnTool,
    { destination: 'hard', sources: ['target'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { target: 'x' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.lstat(path.join(root, 'hard'))).ino).toBe((await fs.lstat(path.join(root, 'target'))).ino);
      },
    },
  ),
  toolCase(
    'creates a relative symbolic link',
    lnTool,
    {
      destination: 'rel',
      relative: true,
      sources: ['target'],
      symbolic: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { target: 'x' }),
      symlink: { path: 'rel', target: 'target' },
    },
  ),
  toolCase(
    'replaces a symbolic link with force',
    lnTool,
    {
      destination: 'rel',
      force: true,
      sources: ['target'],
      symbolic: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { rel: { symlink: 'target' }, target: 'x' }),
      symlink: { path: 'rel', target: 'target' },
    },
  ),
  toolCase(
    'rejects reading a regular file',
    readlinkTool,
    { paths: ['target'] },
    { before: async ({ root }): Promise<void> => await fixture(root, { target: 'x' }), error: 'not-file' },
  ),
  toolCase(
    'changes modes recursively and by reference',
    chmodTool,
    {
      changes: true,
      mode: '600',
      paths: ['a'],
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { a: 'x' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect(modeBits((await fs.stat(path.join(root, 'a'))).mode)).toBe(magic0o600);
      },
    },
  ),
  toolCase(
    'changes modes recursively',
    chmodTool,
    {
      mode: 'u=rwx,go=rx',
      paths: ['dir'],
      recursive: true,
      verbose: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { dir: null, [namedKey100]: 'x' }),
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect(modeBits((await fs.stat(path.join(root, 'dir/b'))).mode)).toBe(magic0o755);
      },
    },
  ),
  toolCase(
    'rejects a change without a mode or reference',
    chmodTool,
    { paths: ['a'] },
    { before: async ({ root }): Promise<void> => await fixture(root, { a: 'x' }), error: 'invalid' },
  ),
  toolCase(
    'rejects an invalid mode',
    chmodTool,
    { mode: 'bad', paths: ['a'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { a: 'x' }),
      error: 'invalid',
    },
  ),
  toolCase(
    'changes modes by reference',
    chmodTool,
    { paths: ['dir/b'], reference: 'a' },
    {
      before: async ({ root }): Promise<void> => {
        await fixture(root, {
          a: 'x',
          dir: null,
          [namedKey100]: 'x',
        });
        await fs.chmod(path.join(root, 'a'), magic0o600);
      },
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect(modeBits((await fs.stat(path.join(root, 'dir/b'))).mode)).toBe(magic0o600);
      },
    },
  ),
]);

const HASH_CASES: readonly ToolCase[] = Object.freeze([
  toolCase(
    'hashes files, multiple files and stdin',
    hashTool,
    { files: ['a'] },
    { before: async ({ root }): Promise<void> => await fixture(root, { a: 'hello' }), stdoutMatches: /^2cf24dba/u },
  ),
  toolCase(
    'tags an md5 hash',
    hashTool,
    {
      algorithm: 'md5',
      files: ['a'],
      tag: true,
    },
    { before: async ({ root }): Promise<void> => await fixture(root, { a: 'hello' }), stdoutContains: 'MD5 (a) =' },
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
      before: async ({ root }): Promise<void> =>
        await fixture(root, {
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
      before: async ({ root }): Promise<void> =>
        await fixture(root, {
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
      before: async ({ root }): Promise<void> =>
        await fixture(root, {
          dir: null,
          [namedKey98]: '12345',
          [namedKey103]: { hardlink: 'dir/a' },
        }),
      check: async (result, { root }): Promise<void> =>
        expect(text(result)).toBe(`${Math.ceil(await duAllocated(root) / magic1024)}\tdir\n`),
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
      before: async ({ root }): Promise<void> =>
        await fixture(root, {
          dir: null,
          [namedKey98]: '12345',
          [namedKey103]: { hardlink: 'dir/a' },
        }),
      check: async (result, { root }): Promise<void> =>
        expect(text(result)).toBe(`${humanSize(await duAllocated(root))}\tdir\n`),
    },
  ),
  toolCase(
    'finds by name, type, size, time, depth, perm and newer',
    findTool,
    { name: '*.txt', paths: ['dir'] },
    { before: findTree, stdoutContains: 'a.txt' },
  ),
  toolCase(
    'finds directories by type',
    findTool,
    { paths: ['dir'], type: 'd' },
    { before: findTree, stdoutContains: 'dir/sub' },
  ),
  toolCase(
    'finds by size',
    findTool,
    { paths: ['dir'], size: '+1' },
    { before: findTree, stdoutContains: 'a.txt' },
  ),
  toolCase(
    'finds by modification time',
    findTool,
    { mtime: '+1', paths: ['dir'] },
    { before: findTree, stdoutContains: 'a.txt' },
  ),
  toolCase(
    'respects maxDepth',
    findTool,
    { maxDepth: magic0, paths: ['dir'] },
    { before: findTree, check: (result): void => expect(text(result)).not.toContain('a.txt') },
  ),
  toolCase(
    'finds by permission bits',
    findTool,
    { paths: ['dir'], perm: '644' },
    { before: findTree, stdoutContains: 'a.txt' },
  ),
  toolCase(
    'finds entries newer than a file',
    findTool,
    { newer: 'dir/a.txt', paths: ['dir'] },
    { before: findTree, stdoutContains: 'b.log' },
  ),
  toolCase(
    'separates results with NUL bytes',
    findTool,
    {
      name: '*.txt',
      paths: ['dir'],
      print0: true,
    },
    { before: findTree, stdoutContains: '\0' },
  ),
  toolCase(
    'finds empty files and directories',
    findTool,
    { empty: true, paths: ['dir'] },
    { before: findTree, stdoutContains: 'sub' },
  ),
]);
defineToolCases(
  'hash, du, df and find',
  setup,
  HASH_CASES,
);
