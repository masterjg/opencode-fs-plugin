import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  arrayOf,
  numberOf,
  recordOf,
} from '../values.js';
import {
  defineFaultGroups,
  defineScenarioGroups,
  installFaultRuntime,
} from './tool-fault-mapping-support.js';
import { expect, vi } from 'vitest';
import { gunzipTool, gzipTool } from '../../src/tools/gzip.js';
import {
  harness,
  type Row,
  type Scenario,
} from './tool-fault-mapping-harness.js';
import {
  magic0,
  magic0x00,
  magic0x61,
  magic0x62,
  magic1,
} from '../magic-numbers.js';
import { namedKey70, namedKey74 } from '../named-keys.js';
import {
  pathExists,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { grepTool } from '../../src/tools/grep.js';
import { idTool } from '../../src/tools/id.js';
import { lnTool } from '../../src/tools/ln.js';
import { lsTool } from '../../src/tools/ls.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { pasteTool } from '../../src/tools/paste.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { rmdirTool } from '../../src/tools/rmdir.js';

vi.mock(
  'node:fs/promises',
  async (importOriginal: <T = unknown>() => Promise<T>): Promise<typeof fs> =>
    await (await import('./fault-mock.js')).wrapFsMock(importOriginal),
);
installFaultRuntime();
const expectFiles = async (root: string, names: readonly string[]): Promise<void> => {
  await Promise.all(
    names.map(async (name: string): Promise<void> => {
      expect(await pathExists(path.join(root, name))).toBe(true);
    }),
  );
};
type RowGroup = readonly [string, readonly Row[]];
const DSL_GROUPS: readonly RowGroup[] = [
  [
    'tool branch coverage',
    [
      [
        'walks grep trees including directory entries',
        grepTool,
        {
          paths: ['.'],
          pattern: 'needle',
          recursive: true,
        },
        { exitCode: magic0, stdoutContains: 'b.txt:needle' },
        async ({ root }): Promise<void> => {
          await fs.mkdir(path.join(root, 'sub'));
          await harness.put(
            root,
            'a.txt',
            'needle\n',
          );
          await harness.put(
            root,
            path.join('sub', 'b.txt'),
            'needle\n',
          );
        },
      ],
      [
        'reports a binary grep file that does not match',
        grepTool,
        { paths: ['bin.dat'], pattern: 'zzz' },
        {
          before: async ({ root }): Promise<void> => {
            await harness.put(
              root,
              'bin.dat',
              Buffer.from([
                magic0x61,
                magic0x00,
                magic0x62,
              ]),
            );
          },
          exitCode: magic1,
          stdoutEquals: '',
        },
      ],
      [
        'prints each grep context row once across overlapping windows',
        grepTool,
        {
          context: magic1,
          paths: ['rows.txt'],
          pattern: 'one|two',
        },
        { stdoutEquals: 'one\ntwo\nthree\n' },
        async ({ root }): Promise<void> => {
          await harness.put(
            root,
            'rows.txt',
            'one\ntwo\nthree\nfour\n',
          );
        },
      ],
      [
        'maps a corrupt gunzip stdin',
        gunzipTool,
        {},
        { error: 'io', stdin: 'not gzip' },
      ],
      [
        'prefixes grep match-only output with file names and line numbers',
        grepTool,
        {
          lineNumbers: true,
          onlyMatching: true,
          paths: ['a.txt', 'b.txt'],
          pattern: 'foo',
        },
        { stdoutEquals: 'a.txt:1:foo\nb.txt:1:foo\n' },
        async ({ root }): Promise<void> => {
          await harness.files(root, { [namedKey70]: 'foo bar\n', [namedKey74]: 'foo baz\n' });
        },
      ],
      [
        'reads a paste file without a trailing newline',
        pasteTool,
        { paths: ['raw.txt'] },
        {
          before: async ({ root }): Promise<void> => {
            await harness.put(
              root,
              'raw.txt',
              'a\nb',
            );
          },
          stdoutEquals: 'a\nb\n',
        },
      ],
      [
        'prefixes grep counts with file names',
        grepTool,
        {
          count: true,
          paths: ['a.txt', 'b.txt'],
          pattern: 'hit',
        },
        { stdoutEquals: 'a.txt:2\nb.txt:0\n' },
        async ({ root }): Promise<void> => {
          await harness.files(root, { [namedKey70]: 'hit\nhit\n', [namedKey74]: 'miss\n' });
        },
      ],
      [
        'maps a failing parent removal after rmdir -p',
        rmdirTool,
        { parents: true, paths: ['outer/inner'] },
        {
          before: async ({ root }): Promise<void> => {
            await fs.mkdir(path.join(
              root,
              'outer',
              'inner',
            ), { recursive: true });
            harness.add({
              code: 'EACCES',
              op: 'rmdir',
              path: 'outer',
              skip: magic1,
            });
          },
          error: 'access',
        },
      ],
      [
        'lists recursive subdirectories by their requested path',
        lsTool,
        { paths: ['tree'], recursive: true },
        { stdoutContains: 'tree/sub:' },
        async ({ root }): Promise<void> => {
          await fs.mkdir(path.join(
            root,
            'tree',
            'sub',
          ), { recursive: true });
          await harness.put(root, path.join(
            'tree',
            'sub',
            'leaf',
          ));
        },
      ],
      [
        'reports a source pipe stage that starts without input bytes',
        pipeTool,
        { stages: [{ args: { content: 'x' }, tool: 'tee' }] },
        {
          check: (result: DeepReadonly<RunSpecResult<never>>): void => {
            const stages: unknown[] = arrayOf(result.result.metadata.stages, 'stages');
            const first: Record<string, unknown> = recordOf(stages[magic0], 'stage');
            expect(numberOf(first.bytesIn)).toBe(magic0);
          },
          stdoutEquals: 'x',
        },
      ],
    ],
  ],
];

const SCENARIO_GROUPS: (readonly [string, readonly Scenario[]])[] = [
  [
    'tool branch coverage',
    [
      [
        'maps grep resolve failures and the silent flag',
        async ({ sb }): Promise<void> => {
          await harness.fail(
            grepTool,
            { paths: ['missing.txt'], pattern: 'x' },
            sb,
            'not-found',
          );
          const silent = await runSpec(
            grepTool,
            {
              noMessages: true,
              paths: ['missing.txt'],
              pattern: 'x',
            },
            sb,
          );
          expect(silent.result.exitCode).toBe(magic1);
          expect(silent.result.stdout.toString()).toBe('');
        },
      ],
      [
        'skips unreadable grep targets with and without the silent flag',
        async ({ root, sb }): Promise<void> => {
          await harness.put(
            root,
            'a.txt',
            'hit\n',
          );
          await harness.put(
            root,
            'b.txt',
            'hit\n',
          );
          const silent = await harness.runFault(
            grepTool,
            {
              noMessages: true,
              paths: ['a.txt', 'b.txt'],
              pattern: 'hit',
            },
            sb,
            {
              code: 'EACCES',
              op: 'readFile',
              path: 'a.txt',
            },
          );
          expect(silent.result.exitCode).toBe(magic0);
          expect(silent.result.stdout.toString()).toBe('b.txt:hit\n');
          await harness.fault(grepTool, { paths: ['a.txt', 'b.txt'], pattern: 'hit' }, sb, {
            code: 'EACCES',
            op: 'readFile',
            path: 'a.txt',
          });
        },
      ],
      [
        'ignores a failing source unlink after gzip and gunzip',
        async ({ root, sb }): Promise<void> => {
          await fs.writeFile(path.join(root, 'one.txt'), 'payload');
          const compressed = await harness.runFault(gzipTool, { paths: ['one.txt'] }, sb, {
            code: 'EACCES',
            op: 'unlink',
            path: 'one.txt',
          });
          expect(compressed.result.metadata.files).toEqual(['one.txt']);
          await expectFiles(root, ['one.txt', 'one.txt.gz']);
          await harness.put(
            root,
            'two.txt',
            'payload',
          );
          await runSpec(
            gzipTool,
            { keep: true, paths: ['two.txt'] },
            sb,
          );
          await fs.rm(path.join(root, 'two.txt'));
          const decompressed = await harness.runFault(gunzipTool, { paths: ['two.txt.gz'] }, sb, {
            code: 'EACCES',
            op: 'unlink',
            path: 'two.txt.gz',
          });
          expect(decompressed.result.metadata.files).toEqual(['two.txt.gz']);
          await expectFiles(root, ['two.txt', 'two.txt.gz']);
        },
      ],
      [
        'maps an unreadable gunzip source and keeps a decompressed file',
        async ({ root, sb }): Promise<void> => {
          await fs.writeFile(path.join(root, 'src.txt'), 'hello');
          await runSpec(
            gzipTool,
            { keep: true, paths: ['src.txt'] },
            sb,
          );
          await fs.rm(path.join(root, 'src.txt'));
          const kept = await runSpec(
            gunzipTool,
            { keep: true, paths: ['src.txt.gz'] },
            sb,
          );
          expect(kept.result.metadata.files).toEqual(['src.txt.gz']);
          expect(await pathExists(path.join(root, 'src.txt'))).toBe(true);
          expect(await pathExists(path.join(root, 'src.txt.gz'))).toBe(true);
          const stdout = await runSpec(
            gunzipTool,
            {
              keep: true,
              paths: ['src.txt.gz'],
              stdout: true,
            },
            sb,
          );
          expect(stdout.result.stdout.toString()).toBe('hello');
          await harness.fault(gunzipTool, { paths: ['src.txt.gz'] }, sb, {
            code: 'EACCES',
            op: 'readFile',
            path: 'src.txt.gz',
          });
        },
      ],
      [
        'falls back to numeric ids and an unreadable group table',
        async ({ sb }): Promise<void> => {
          const full = await harness.runFault(idTool, {}, sb, {
            code: 'EACCES',
            op: 'readFile',
            path: '/etc/group',
          });
          expect(full.result.metadata.uid).toBe(os.userInfo().uid);
          const originalUid: (() => number) | undefined = process.getuid;
          const originalGid: (() => number) | undefined = process.getgid;
          Reflect.set(
            process,
            'getuid',
            NO_VALUE,
          );
          Reflect.set(
            process,
            'getgid',
            NO_VALUE,
          );
          try {
            const fallback = await runSpec(
              idTool,
              { only: 'group' },
              sb,
            );
            expect(fallback.result.metadata.gid).toBe(os.userInfo().gid);
          } finally {
            Reflect.set(
              process,
              'getuid',
              originalUid,
            );
            Reflect.set(
              process,
              'getgid',
              originalGid,
            );
          }
        },
      ],
      [
        'maps ln destination stat and unlink failures',
        async (fixture): Promise<void> => {
          await harness.files(fixture.root, { [namedKey70]: 'x' });
          await harness.fault(
            lnTool,
            {
              destination: 'dest',
              source: 'a.txt',
              symbolic: true,
            },
            fixture.sb,
            {
              code: 'EACCES',
              op: 'lstat',
              path: 'dest',
            },
          );
          await harness.put(fixture.root, 'taken');
          await harness.fault(
            lnTool,
            {
              destination: 'taken',
              force: true,
              source: 'a.txt',
              symbolic: true,
            },
            fixture.sb,
            {
              code: 'EACCES',
              op: 'unlink',
              path: 'taken',
            },
          );
          await harness.fault(
            lnTool,
            {
              destination: 'taken',
              force: true,
              source: 'a.txt',
              symbolic: true,
            },
            fixture.sb,
            {
              code: 'ENOENT',
              op: 'unlink',
              path: 'taken',
            },
            'exists',
          );
        },
      ],
      [
        'renders explicit and listed symlinks with unreadable targets',
        async ({ root, sb }): Promise<void> => {
          await harness.put(root, 'target.txt');
          await fs.symlink('target.txt', path.join(root, 'link'));
          const linked = await runSpec(
            lsTool,
            { long: true, paths: ['link'] },
            sb,
          );
          expect(linked.result.stdout.toString()).toContain('link -> target.txt');
          const broken = await harness.runFault(lsTool, { long: true, paths: ['link'] }, sb, {
            code: 'EACCES',
            op: 'readlink',
            path: 'link',
          });
          expect(broken.result.stdout.toString()).not.toContain('->');
          await fs.mkdir(path.join(root, 'dir'));
          await fs.symlink('target.txt', path.join(
            root,
            'dir',
            'inner',
          ));
          const listed = await harness.runFault(lsTool, { long: true, paths: ['dir'] }, sb, {
            code: 'EACCES',
            op: 'readlink',
            path: path.join('dir', 'inner'),
          });
          expect(listed.result.stdout.toString()).not.toContain('->');
        },
      ],
      [
        'maps a directory read failure and skips vanished entries',
        async ({ root, sb }): Promise<void> => {
          await fs.mkdir(path.join(root, 'blocked'));
          await harness.fault(lsTool, { paths: ['blocked'] }, sb, {
            code: 'EACCES',
            op: 'readdir',
            path: 'blocked',
          });
          await fs.mkdir(path.join(root, 'mixed'));
          await harness.put(root, path.join('mixed', 'kept'));
          await harness.put(root, path.join('mixed', 'gone'));
          const listing = await harness.runFault(lsTool, { paths: ['mixed'] }, sb, {
            code: 'ENOENT',
            op: 'lstat',
            path: path.join('mixed', 'gone'),
          });
          expect(listing.result.stdout.toString().trim()).toBe('kept');
        },
      ],
    ],
  ],
];

defineFaultGroups(DSL_GROUPS);
defineScenarioGroups(SCENARIO_GROUPS);
