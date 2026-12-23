import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  harness,
  type Scenario,
  type StatfsValue,
} from './tool-fault-mapping-harness.js';
import {
  magic0,
  magic0xef53,
  magic1,
  magic200,
} from '../magic-numbers.js';
import type { CaseContext } from '../cases.js';
import { chmodTool } from '../../src/tools/chmod.js';
import { curlTool } from '../../src/tools/curl.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { dfTool } from '../../src/tools/df.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import { resolveCommandPaths } from '../../src/tools/command.js';

const failingHandle = function failingHandle(): { close: () => Promise<never>; write: () => Promise<never> } {
  const failing = async (): Promise<never> => {
    await Promise.resolve();
    throw harness.errno('EIO');
  };
  return { close: failing, write: failing };
};

export const SCENARIO_GROUPS: readonly (readonly [string, readonly Scenario[]])[] = [
  [
    'injected tool faults',
    [
      [
        'maps a chmod failure and honors the silent flag',
        async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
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
        async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
          harness.queue(
            magic200,
            new Headers(),
            harness.body([Buffer.from('data')]),
          );
          harness.add({
            op: 'open',
            path: '.part',
            value: failingHandle(),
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
        async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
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
        async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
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
        async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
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
        async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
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
