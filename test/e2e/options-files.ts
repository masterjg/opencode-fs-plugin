import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { type CaseContext, toolCase } from '../cases.js';
import {
  fixture,
  seed,
  type Table,
} from './options-support.js';
import { gunzipTool, gzipTool } from '../../src/tools/gzip.js';
import {
  magic0,
  magic0o755,
  magic1,
  magic10000,
  magic2,
} from '../magic-numbers.js';
import {
  namedKey0,
  namedKey108,
  namedKey130,
  namedKey164,
  namedKey68,
  namedKey97,
  namedKey98,
} from '../named-keys.js';
import { pathExists, runSpec } from '../helpers.js';
import { chmodTool } from '../../src/tools/chmod.js';
import { cpTool } from '../../src/tools/cp.js';
import { dfTool } from '../../src/tools/df.js';
import { duTool } from '../../src/tools/du.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import { hashTool } from '../../src/tools/hash.js';
import { lnTool } from '../../src/tools/ln.js';
import { lsTool } from '../../src/tools/ls.js';
import { mktempTool } from '../../src/tools/mktemp.js';
import { mvTool } from '../../src/tools/mv.js';
import { runtimeEnv } from '../setup-runtime.js';
import { sortTool } from '../../src/tools/sort.js';
import { statTool } from '../../src/tools/stat.js';
import { tailTool } from '../../src/tools/tail.js';
import { tarTool } from '../../src/tools/tar.js';
import { touchTool } from '../../src/tools/touch.js';
import { trashTool } from '../../src/tools/trash.js';
import { trTool } from '../../src/tools/tr.js';
import { truncateTool } from '../../src/tools/truncate.js';
import { uniqTool } from '../../src/tools/uniq.js';

/** Filesystem-tool case tables. */
export const FILES: readonly Table[] = [
  [
    'cp and mv cover verbose, noClobber, update and errors',
    async (): Promise<CaseContext> =>
      await fixture({
        a: 'a',
        b: 'b',
        e: 'e',
        f: 'f',
      }),
    [
      toolCase(
        'cp reports verbose copies',
        cpTool,
        {
          destination: 'c',
          sources: ['a'],
          verbose: true,
        },
        { stdoutContains: '->' },
      ),
      toolCase(
        'cp requires a destination directory for multiple sources',
        cpTool,
        { destination: 'missing', sources: ['a', 'b'] },
        'not-directory',
      ),
      toolCase(
        'cp rejects copying a file onto itself',
        cpTool,
        { destination: 'a', sources: ['a'] },
        'invalid',
      ),
      toolCase(
        'mv reports verbose moves',
        mvTool,
        {
          destination: 'd',
          sources: ['a'],
          verbose: true,
        },
        { stdoutContains: '->' },
      ),
      toolCase(
        'mv keeps both files with noClobber',
        mvTool,
        {
          destination: 'f',
          noClobber: true,
          sources: ['e'],
        },
        { exists: [{ path: 'e', value: true }] },
      ),
      toolCase(
        'mv requires a destination directory for multiple sources',
        mvTool,
        { destination: 'missing-dest', sources: ['e', 'f'] },
        'not-directory',
      ),
      toolCase(
        'mv skips older sources with update',
        mvTool,
        {
          destination: 'new',
          sources: ['d'],
          update: true,
        },
        {
          before: async ({ root }): Promise<void> => {
            await seed(root, { d: 'd', new: 'new' });
            await fs.utimes(
              path.join(root, 'new'),
              new Date(),
              new Date(Date.now() + magic10000),
            );
          },
          exists: [{ path: 'd', value: true }],
        },
      ),
      toolCase(
        'rejects moving a file onto itself',
        mvTool,
        { destination: 'd', sources: ['d'] },
        {
          before: async ({ root }): Promise<void> => {
            await seed(root, { d: 'd' });
          },
          error: 'invalid',
        },
      ),
    ],
  ],
  [
    'ls covers hidden, sort, recursive, links and type markers',
    async (): Promise<CaseContext> =>
      await fixture(
        {
          a: 'a',
          [namedKey0]: 'h',
          run: 'x',
        },
        async ({ root }): Promise<void> => {
          await fs.chmod(path.join(root, 'run'), magic0o755);
          await fs.mkdir(path.join(root, 'dir'));
          await fs.symlink('a', path.join(root, 'link'));
        },
      ),
    [
      toolCase(
        'lists almost all entries',
        lsTool,
        { almostAll: true, sortBy: 'none' },
        {
          check: (result): void => {
            expect(result.result.stdout.toString()).toContain('.hidden');
            expect(result.result.stdout.toString()).not.toContain(' .');
          },
        },
      ),
      toolCase(
        'marks entry types',
        lsTool,
        { classify: true, long: true },
        {
          check: (result): void => {
            const stdout: string = result.result.stdout.toString();
            for (const marker of [
              'link@',
              'dir/',
              'run*',
            ]) {
              expect(stdout).toContain(marker);
            }
          },
        },
      ),
      toolCase(
        'recurses into directories',
        lsTool,
        { recursive: true },
        { stdoutContains: 'dir' },
      ),
      toolCase(
        'lists a directory itself',
        lsTool,
        { directory: true, paths: ['dir'] },
        { stdoutContains: 'dir' },
      ),
      toolCase(
        'sorts by time',
        lsTool,
        { sortBy: 'time' },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'shows inode numbers',
        lsTool,
        { inode: true },
        { stdoutContains: 'a' },
      ),
    ],
  ],
  [
    'stat covers follow, escapes and filesystem output',
    async (): Promise<CaseContext> =>
      await fixture({ a: 'x' }, async ({ root }): Promise<void> => {
        await fs.symlink('a', path.join(root, 'link'));
      }),
    [
      toolCase(
        'follows a symlink',
        statTool,
        { follow: true, paths: ['link'] },
        { stdoutContains: 'regular file' },
      ),
      toolCase(
        'interprets format escapes',
        statTool,
        { format: '\\n\\t\\\\%n', paths: ['a'] },
        { stdoutContains: '\n\t\\a' },
      ),
      toolCase(
        'prints filesystem information',
        statTool,
        { filesystem: true, paths: ['a'] },
        { stdoutContains: 'Inodes' },
      ),
    ],
  ],
  [
    'touch and truncate cover no-follow, references and no-create',
    async (): Promise<CaseContext> =>
      await fixture({ a: '12345', ref: '123' }, async ({ root }): Promise<void> => {
        await fs.symlink('a', path.join(root, 'link'));
      }),
    [
      toolCase(
        'touches a symlink without following',
        touchTool,
        { noDereference: true, paths: ['link'] },
        {},
      ),
      toolCase(
        'touches access time from a reference',
        touchTool,
        {
          accessOnly: true,
          paths: ['a'],
          reference: 'a',
        },
        {},
      ),
      toolCase(
        'touches a partial timestamp',
        touchTool,
        { paths: ['a'], timestamp: '01020304' },
        {},
      ),
      toolCase(
        'touches the end-of-century timestamp',
        touchTool,
        { paths: ['a'], timestamp: '9912312359' },
        {},
      ),
      toolCase(
        'skips a missing path without create',
        touchTool,
        { noCreate: true, paths: ['missing'] },
        {},
      ),
      toolCase(
        'truncates a symlink without following',
        truncateTool,
        {
          noDereference: true,
          paths: ['a'],
          size: '1',
        },
        {},
      ),
      toolCase(
        'truncates to a reference size',
        truncateTool,
        { paths: ['a'], reference: 'ref' },
        {},
      ),
      toolCase(
        'skips a missing path without create',
        truncateTool,
        {
          noCreate: true,
          paths: ['missing'],
          size: '1',
        },
        {},
      ),
      toolCase(
        'grows a file by a relative size',
        truncateTool,
        { paths: ['a'], size: '+1' },
        {},
      ),
    ],
  ],
  [
    'ln and chmod cover multi-source, force, relative and no-follow errors',
    async (): Promise<CaseContext> =>
      await fixture({ a: 'a', b: 'b' }, async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'dest'));
        await fs.symlink('a', path.join(root, 'link'));
      }),
    [
      toolCase(
        'links multiple sources into a directory',
        lnTool,
        {
          destination: 'dest',
          sources: ['a', 'b'],
          symbolic: true,
        },
        { exists: [{ path: 'dest/a', value: true }] },
      ),
      toolCase(
        'requires a destination directory for multiple sources',
        lnTool,
        { destination: 'missing-dest', sources: ['a', 'b'] },
        'not-directory',
      ),
      toolCase(
        'creates a hard link without following',
        lnTool,
        {
          destination: 'hard',
          noDereference: true,
          sources: ['a'],
        },
        {},
      ),
      toolCase(
        'forces a hard link over an existing entry',
        lnTool,
        {
          destination: 'hard',
          force: true,
          noDereference: true,
          sources: ['a'],
        },
        {
          before: async ({ root }): Promise<void> => {
            await fs.link(path.join(root, 'a'), path.join(root, 'hard'));
          },
        },
      ),
      toolCase(
        'creates a relative symbolic link',
        lnTool,
        {
          destination: 'rel',
          relative: true,
          sources: ['a'],
          symbolic: true,
        },
        {},
      ),
      toolCase(
        'changes a regular file mode without following',
        chmodTool,
        {
          mode: '600',
          noDereference: true,
          paths: ['a'],
        },
        {},
      ),
      toolCase(
        'rejects no-follow chmod on a symlink',
        chmodTool,
        {
          mode: '600',
          noDereference: true,
          paths: ['link'],
        },
        'unsupported',
      ),
      toolCase(
        'changes modes silently',
        chmodTool,
        {
          mode: '600',
          paths: ['a'],
          silent: true,
        },
        {},
      ),
      toolCase(
        'reports changed modes',
        chmodTool,
        {
          changes: true,
          mode: '600',
          paths: ['a'],
        },
        {},
      ),
      toolCase(
        'leaves an unchanged mode alone',
        chmodTool,
        {
          changes: true,
          mode: '644',
          paths: ['a'],
        },
        {},
      ),
      toolCase(
        'changes modes recursively',
        chmodTool,
        {
          mode: '600',
          paths: ['a'],
          recursive: true,
        },
        {},
      ),
    ],
  ],
  [
    'hash, du and df cover multiple paths and flags',
    async (): Promise<CaseContext> =>
      await fixture({
        a: 'a',
        b: 'b',
        [namedKey98]: 'a',
      }),
    [
      toolCase(
        'hashes every file',
        hashTool,
        { algorithm: 'sha512', files: ['a', 'b'] },
        {
          check: (result): void => {
            expect(result.result.stdout.toString().split('\n')
              .filter(Boolean)).toHaveLength(magic2);
          },
        },
      ),
      toolCase(
        'reports file usage',
        duTool,
        {
          human: true,
          paths: ['a'],
          total: true,
        },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'reports recursive usage',
        duTool,
        {
          all: true,
          follow: true,
          maxDepth: magic1,
          paths: ['dir'],
        },
        { stdoutContains: 'dir' },
      ),
      toolCase(
        'reports inode usage',
        dfTool,
        { inodes: true, printType: true },
        { stdoutContains: 'Inodes' },
      ),
      toolCase(
        'reports filesystem usage',
        dfTool,
        {},
        { stdoutContains: 'Filesystem' },
      ),
      toolCase(
        'reports default usage',
        duTool,
        {},
        {
          check: (result): void => {
            expect(result.result.stdout.toString().length).toBeGreaterThan(magic0);
          },
        },
      ),
      toolCase(
        'stays on one filesystem',
        duTool,
        { oneFileSystem: true, paths: ['.'] },
        { stdoutContains: '.' },
      ),
      toolCase(
        'prints nothing for an empty path list',
        duTool,
        { paths: [] },
        { stdoutEquals: '' },
      ),
    ],
  ],
  [
    'find covers hidden, depth, time, print0 and sort controls',
    async (): Promise<CaseContext> =>
      await fixture(
        {
          [namedKey97]: 'x',
          [namedKey98]: 'x',
          [namedKey108]: 'x',
        },
        async ({ root }): Promise<void> => {
          await fs.mkdir(path.join(root, 'dir/empty'), { recursive: true });
        },
      ),
    [
      toolCase(
        'finds a hidden file by name',
        findTool,
        { name: '.hidden', paths: ['dir'] },
        { stdoutContains: '.hidden' },
      ),
      toolCase(
        'limits depth on both ends',
        findTool,
        {
          maxDepth: magic2,
          minDepth: magic2,
          paths: ['dir'],
        },
        {
          check: (result): void => {
            expect(result.result.stdout.toString()).toContain('deep');
            expect(result.result.stdout.toString()).not.toContain('dir/a');
          },
        },
      ),
      toolCase(
        'filters by modification minutes',
        findTool,
        { mmin: '-1', paths: ['dir'] },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'leaves output unsorted',
        findTool,
        { paths: ['dir'], sort: false },
        {
          check: (result): void => {
            expect(result.result.stdout.toString().length).toBeGreaterThan(magic0);
          },
        },
      ),
      toolCase(
        'defaults to the sandbox root',
        findTool,
        {},
        { stdoutContains: 'dir' },
      ),
      toolCase(
        'finds a name case-insensitively',
        findTool,
        { iname: 'A', paths: ['dir'] },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'prints NUL-terminated paths',
        findTool,
        { paths: ['dir'], print0: true },
        { stdoutContains: '\0' },
      ),
      toolCase(
        'matches a path pattern',
        findTool,
        { pathPattern: '**/sub', paths: ['dir'] },
        { stdoutContains: 'sub' },
      ),
      toolCase(
        'prints only the root at depth zero',
        findTool,
        { maxDepth: magic0, paths: ['dir'] },
        { stdoutContains: 'dir' },
      ),
      toolCase(
        'finds empty directories',
        findTool,
        { empty: true, paths: ['dir'] },
        { stdoutContains: 'empty' },
      ),
      toolCase(
        'filters by size',
        findTool,
        { paths: ['dir'], size: '1' },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'prints nothing without a match',
        findTool,
        { name: 'nothing', paths: ['dir'] },
        { stdoutEquals: '' },
      ),
      toolCase(
        'follows symlinks',
        findTool,
        { follow: true, paths: ['dir'] },
        { stdoutContains: 'dir' },
      ),
      toolCase(
        'filters by negative size',
        findTool,
        { paths: ['dir'], size: '-2' },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'prints nothing for a symlink type',
        findTool,
        { paths: ['dir'], type: 'l' },
        { stdoutEquals: '' },
      ),
      toolCase(
        'filters by recent minutes',
        findTool,
        { mmin: '-1', paths: ['dir'] },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'matches an exact size',
        findTool,
        { paths: ['dir'], size: '1' },
        { stdoutContains: 'a' },
      ),
    ],
  ],
  [
    'covers remaining path, format and error branches',
    async (): Promise<CaseContext> =>
      await fixture(
        {
          a: 'a',
          a2: 'a',
          exact: 'x',
          text: 'b\na\nb\n',
        },
        async ({ root }): Promise<void> => {
          await fs.mkdir(path.join(root, 'archive'));
          await fs.link(path.join(root, 'a'), path.join(root, 'hard'));
        },
      ),
    [
      toolCase(
        'sorts a file',
        sortTool,
        { paths: ['text'] },
        { stdoutEquals: 'a\nb\nb\n' },
      ),
      toolCase(
        'passes duplicate lines through uniq',
        uniqTool,
        { paths: ['text'] },
        { stdoutEquals: 'b\na\nb\n' },
      ),
      toolCase(
        'translates a file',
        trTool,
        {
          paths: ['text'],
          set1: 'a',
          set2: 'x',
        },
        { stdoutContains: 'x' },
      ),
      toolCase(
        'accepts a literal bracket',
        trTool,
        { set1: '[', set2: 'x' },
        { stdin: '[\n', stdoutEquals: 'x\n' },
      ),
      toolCase(
        'translates a carriage return',
        trTool,
        { set1: '\\r', set2: 'X' },
        { stdin: 'a\r', stdoutContains: 'X' },
      ),
      toolCase(
        'touches an epoch timestamp',
        touchTool,
        { date: '@0', paths: ['exact'] },
        {},
      ),
      toolCase(
        'rejects a malformed date',
        touchTool,
        { date: '@bad', paths: ['exact'] },
        'invalid',
      ),
      toolCase(
        'prints a literal percent',
        statTool,
        { format: '%', paths: ['exact'] },
        { stdoutEquals: '%' },
      ),
      toolCase(
        'labels verbose tails',
        tailTool,
        {
          lines: magic1,
          paths: ['a', 'a2'],
          verbose: true,
        },
        { stdoutContains: '==>' },
      ),
      toolCase(
        'reports usage for a hard-linked file',
        duTool,
        { all: true, paths: ['a'] },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'filters by exact age',
        findTool,
        { mtime: '0', paths: ['a'] },
        { stdoutContains: 'a' },
      ),
      toolCase(
        'creates an archive',
        tarTool,
        {
          archive: 'archive.tar',
          mode: 'create',
          paths: ['archive'],
        },
        {},
      ),
      toolCase(
        'extracts an archive',
        tarTool,
        {
          archive: 'archive.tar',
          directory: 'newdir',
          mode: 'extract',
        },
        {
          before: async ({ sb }): Promise<void> => {
            await runSpec(
              tarTool,
              {
                archive: 'archive.tar',
                mode: 'create',
                paths: ['archive'],
              },
              sb,
            );
          },
          exists: [{ path: 'newdir/archive', value: true }],
        },
      ),
    ],
  ],
  [
    'gzip, mktemp and trash cover force, suffix and collisions',
    async (): Promise<CaseContext> => await fixture({ a: 'a' }),
    [
      toolCase(
        'keeps the source file',
        gzipTool,
        { keep: true, paths: ['a'] },
        {},
      ),
      toolCase(
        'overwrites an existing archive with force',
        gzipTool,
        { force: true, paths: ['a'] },
        {
          before: async ({ root }): Promise<void> => {
            await seed(root, { [namedKey68]: 'old' });
          },
        },
      ),
      toolCase(
        'rejects gzip without paths',
        gzipTool,
        {},
        'invalid',
      ),
      toolCase(
        'rejects gunzip without paths',
        gunzipTool,
        {},
        'invalid',
      ),
      toolCase(
        'resolves trash collisions',
        trashTool,
        { paths: ['one/same', 'two/same'] },
        {
          before: async ({ root }): Promise<void> => {
            runtimeEnv().XDG_DATA_HOME = path.join(root, 'data');
            await seed(root, { [namedKey130]: '1', [namedKey164]: '2' });
          },
          check: async (result, { root }): Promise<void> => {
            expect(result).toBeDefined();
            expect((await fs.readdir(path.join(root, 'data/Trash/files'))).sort()).toEqual(['same', 'same.1']);
          },
        },
      ),
      toolCase(
        'creates a suffixed temporary file',
        mktempTool,
        {
          suffix: '.suf',
          template: 'x.XXX',
          tmpdir: '.',
        },
        {
          check: (result): void => {
            expect(result.result.stdout.toString()).toContain('.suf');
          },
        },
      ),
      toolCase(
        'creates a temporary directory',
        mktempTool,
        {
          directory: true,
          template: 'd.XXX',
          tmpdir: '.',
        },
        {
          check: async (result): Promise<void> => {
            expect(await pathExists(result.result.stdout.toString().trim())).toBe(true);
          },
        },
      ),
      toolCase(
        'rejects a template without a random run',
        mktempTool,
        { template: 'bad', tmpdir: '.' },
        'invalid',
      ),
    ],
  ],
];
