import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  defineFaultGroups,
  defineScenarioGroups,
  installFaultRuntime,
} from './tool-fault-mapping-support.js';
import { expect, vi } from 'vitest';
import {
  harness,
  type Row,
  type Scenario,
  type StatfsValue,
} from './tool-fault-mapping-harness.js';
import {
  magic0,
  magic0x1234,
  magic0xef53,
  magic1,
  magic200,
  magic3,
  magic302,
} from '../magic-numbers.js';
import type { CaseContext } from '../cases.js';
import { chmodTool } from '../../src/tools/chmod.js';
import { cpTool } from '../../src/tools/cp.js';
import { curlTool } from '../../src/tools/curl.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { dfTool } from '../../src/tools/df.js';
import { findTool } from '../../src/tools/find.js';
import { resolveCommandPaths } from '../../src/tools/command.js';

vi.mock(
  'node:fs/promises',
  async (importOriginal: <T = unknown>() => Promise<T>): Promise<typeof fs> =>
    await (await import('./fault-mock.js')).wrapFsMock(importOriginal),
);
installFaultRuntime();
type FaultRowGroup = readonly [string, readonly Row[]];
const DSL_GROUPS: readonly FaultRowGroup[] = [
  [
    'injected tool faults',
    [
      [
        'maps a destination lstat failure while planning a copy',
        cpTool,
        { destination: 'missing.txt', sources: ['source.txt'] },
        'access',
        async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
          await harness.put(root, 'source.txt');
          harness.add({
            code: 'EACCES',
            op: 'lstat',
            path: path.join(root, 'missing.txt'),
            skip: magic1,
          });
        },
      ],
      [
        'cancels a redirect body and buffers a Buffer chunk',
        curlTool,
        { url: 'http://example.invalid/start' },
        {
          before: (): void => {
            harness.queue(
              magic302,
              new Headers({ location: 'http://example.invalid/next' }),
              harness.cancelBody([Buffer.from('x')]),
            );
            harness.queue(
              magic200,
              new Headers(),
              harness.body([Buffer.from('done')]),
            );
          },
          metadata: { status: magic200 },
          stdoutEquals: 'done',
        },
      ],
      [
        'maps a destination lstat failure while checking inodes',
        cpTool,
        { destination: 'target.txt', sources: ['source.txt'] },
        'access',
        async ({ root }): Promise<void> => {
          await harness.put(
            root,
            'source.txt',
            'source',
          );
          await harness.put(
            root,
            'target.txt',
            'target',
          );
          harness.add({
            code: 'EACCES',
            op: 'lstat',
            path: path.join(root, 'target.txt'),
            skip: magic3,
          });
        },
      ],
      [
        'renders an unknown filesystem type by its numeric magic',
        findTool,
        { fstype: '0x1234', paths: ['.'] },
        { metadata: { found: magic1 } },
        async ({ root }): Promise<void> => {
          await harness.put(
            root,
            'a',
            'a',
          );
          harness.add({
            op: 'statfs',
            path: root,
            value: harness.statfs(
              magic0x1234,
              magic1,
              magic1,
            ),
          });
        },
      ],
      [
        'maps a statfs failure to an access error',
        dfTool,
        { paths: ['.'] },
        {
          before: ({ root }: DeepReadonly<CaseContext>): void => {
            harness.add({
              code: 'EACCES',
              op: 'statfs',
              path: root,
            });
          },
          error: 'access',
        },
      ],
      [
        'treats an unreadable symlink target as empty for -lname',
        findTool,
        { lname: 'target', paths: ['.'] },
        { metadata: { found: magic0 } },
        async ({ root }): Promise<void> => {
          await fs.symlink('target', path.join(root, 'link'));
          harness.add({
            code: 'EACCES',
            op: 'readlink',
            path: path.join(root, 'link'),
          });
        },
      ],
      [
        'treats an unreadable symlink target as empty for -printf %l',
        findTool,
        { paths: ['.'], printf: '%l\n' },
        {
          before: async ({ root }): Promise<void> => {
            await fs.symlink('target', path.join(root, 'link'));
            harness.add({
              code: 'EACCES',
              op: 'readlink',
              path: path.join(root, 'link'),
            });
          },
          stdoutEquals: '\n',
        },
      ],
    ],
  ],
];

const SCENARIO_GROUPS: readonly (readonly [string, readonly Scenario[]])[] = [
  [
    'injected tool faults',
    [
      [
        'maps a chmod failure and honors the silent flag',
        async ({ root, sb }): Promise<void> => {
          await harness.put(
            root,
            'mode.txt',
            'x',
          );
          const mode: string = path.join(root, 'mode.txt');
          await harness.fault(chmodTool, { mode: '600', paths: ['mode.txt'] }, sb, {
            code: 'EPERM',
            op: 'chmod',
            path: mode,
          });
          const silent = await harness.runFault(
            chmodTool,
            {
              mode: '600',
              paths: ['mode.txt'],
              silent: true,
            },
            sb,
            {
              code: 'EPERM',
              op: 'chmod',
              path: mode,
            },
          );
          expect(silent.result.metadata.changed).toEqual(['mode.txt']);
        },
      ],
      [
        'cleans up a partial download when close and removal fail',
        async ({ root, sb }): Promise<void> => {
          harness.queue(
            magic200,
            new Headers(),
            harness.body([Buffer.from('data')]),
          );
          const failing = async (): Promise<never> => {
            await Promise.resolve();
            throw harness.errno('EIO');
          };
          const handle: { close: () => Promise<never>; write: () => Promise<never> } = {
            close: failing,
            write: failing,
          };
          harness.add({
            op: 'open',
            path: '.part',
            value: handle,
          });
          harness.add({
            code: 'EACCES',
            op: 'rm',
            path: '.part',
          });
          await harness.fail(
            curlTool,
            { output: 'file.bin', url: 'http://example.invalid/file' },
            sb,
            'io',
          );
          expect(await fs.readdir(root)).toEqual([]);
        },
      ],
      [
        'maps a rename failure after the download handle is closed',
        async ({ root, sb }): Promise<void> => {
          harness.queue(
            magic200,
            new Headers(),
            harness.body([Buffer.from('data')]),
          );
          await harness.fault(
            curlTool,
            { output: 'file.bin', url: 'http://example.invalid/file' },
            sb,
            {
              code: 'EXDEV',
              op: 'rename',
              path: '.part',
            },
            'cross-device',
          );
          expect(await fs.readdir(root)).toEqual([]);
        },
      ],
      [
        'reports zero inode and block usage without dividing by zero',
        async ({ root, sb }): Promise<void> => {
          const stats: StatfsValue = harness.statfs(
            magic0xef53,
            magic0,
            magic0,
          );
          const space = await harness.runFault(dfTool, { paths: ['.'] }, sb, {
            op: 'statfs',
            path: root,
            value: stats,
          });
          expect(space.result.stdout.toString()).toContain('0%');
          const inodes = await harness.runFault(dfTool, { inodes: true, paths: ['.'] }, sb, {
            op: 'statfs',
            path: root,
            value: stats,
          });
          expect(inodes.result.stdout.toString()).toContain('0%');
        },
      ],
      [
        'falls back to numeric ids when the passwd and group tables are unreadable',
        async ({ root, sb }): Promise<void> => {
          await harness.put(
            root,
            'a',
            'a',
          );
          const user = await harness.runFault(findTool, { paths: ['.'], user: 'definitely-not-a-user' }, sb, {
            code: 'EACCES',
            op: 'readFile',
            path: '/etc/passwd',
          });
          expect(user.result.metadata.found).toBe(magic0);
          const group = await harness.runFault(findTool, { group: 'definitely-not-a-group', paths: ['.'] }, sb, {
            code: 'EACCES',
            op: 'readFile',
            path: '/etc/group',
          });
          expect(group.result.metadata.found).toBe(magic0);
        },
      ],
      [
        'maps a raw command path stat failure',
        async ({ root }): Promise<void> => {
          harness.add({
            code: 'EACCES',
            op: 'stat',
            path: root,
          });
          await expect(resolveCommandPaths(
            [root],
            root,
            magic1,
          )).rejects.toMatchObject({ code: 'access' });
        },
      ],
    ],
  ],
];

defineFaultGroups(DSL_GROUPS);
defineScenarioGroups(SCENARIO_GROUPS);
