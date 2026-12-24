import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  harness,
  type Scenario,
  scenarioGroup,
  scenarioOf,
  type StatfsValue,
} from './tool-fault-mapping-harness.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { seedFor, toolHarness } from './tool-fault-mapping-failures.js';
import { chmodTool } from '../../src/tools/chmod.js';
import { curlTool } from '../../src/tools/curl.js';
import { dfTool } from '../../src/tools/df.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import { NUMBER_61267 } from '../numbers.js';
import { queueOk } from './tool-fault-mapping-fixtures.js';
import { resolveCommandPaths } from '../../src/tools/command.js';

const CHMOD_INPUT = { mode: '600', paths: ['mode.txt'] };
const CHMOD_SILENT = {
  mode: '600',
  paths: ['mode.txt'],
  silent: true,
};
const CURL_FILE = { output: 'file.bin', url: 'http://example.invalid/file' };
const DF_SPACE = { paths: ['.'] };
const DF_INODES = { inodes: true, paths: ['.'] };
const FIND_USER = { paths: ['.'], user: 'definitely-not-a-user' };
const FIND_GROUP = { group: 'definitely-not-a-group', paths: ['.'] };

const failingHandle = function failingHandle(): { close: () => Promise<never>; write: () => Promise<never> } {
  const failing = async (): Promise<never> => {
    await Promise.resolve();
    throw harness.errno('EIO');
  };
  return { close: failing, write: failing };
};

const GROUPS: readonly (readonly [string, readonly Scenario[]])[] = [
  scenarioGroup(
    'injected tool faults',
    scenarioOf('maps a chmod failure and honors the silent flag', async ({ root, sb }): Promise<void> => {
      await seedFor(root)([['mode.txt', 'x']]);
      const mode: string = path.join(root, 'mode.txt');
      await toolHarness(chmodTool).fail(sb, [[CHMOD_INPUT, `chmod:${mode}:EPERM`]]);
      const silent = await toolHarness(chmodTool).fault(sb, [CHMOD_SILENT, `chmod:${mode}:EPERM`]);
      expect(silent.result.metadata.changed).toEqual(['mode.txt']);
    }),
    scenarioOf('cleans up a partial download when close and removal fail', async ({ root, sb }): Promise<void> => {
      queueOk(['data']);
      harness.add({ ...{ op: 'open', path: '.part' }, ...{ value: failingHandle() } });
      harness.addFault('rm', '.part');
      await toolHarness(curlTool).check(sb, [CURL_FILE, 'io']);
      expect(await fs.readdir(root)).toEqual([]);
    }),
    scenarioOf('maps a rename failure after the download handle is closed', async ({ root, sb }): Promise<void> => {
      queueOk(['data']);
      await toolHarness(curlTool).fail(sb, [[CURL_FILE, 'rename:.part:EXDEV:0:cross-device']]);
      expect(await fs.readdir(root)).toEqual([]);
    }),
    scenarioOf('reports zero inode and block usage without dividing by zero', async ({ root, sb }): Promise<void> => {
      const type: number = NUMBER_61267;
      const blocks: number = ZERO;
      const files: number = ZERO;
      const stats: StatfsValue = harness.statfs(
        type,
        blocks,
        files,
      );
      const valueFault = { ...{ op: 'statfs', path: root }, ...{ value: stats } };
      const space = await toolHarness(dfTool).value(sb, [DF_SPACE, valueFault]);
      expect(space.result.stdout.toString()).toContain('0%');
      const inodes = await toolHarness(dfTool).value(sb, [DF_INODES, valueFault]);
      expect(inodes.result.stdout.toString()).toContain('0%');
    }),
    scenarioOf(
      'falls back to numeric ids when the passwd and group tables are unreadable',
      async ({ root, sb }): Promise<void> => {
        await seedFor(root)([['a', 'x']]);
        const user = await toolHarness(findTool).fault(sb, [FIND_USER, 'readFile:/etc/passwd']);
        expect(user.result.metadata.found).toBe(ZERO);
        const group = await toolHarness(findTool).fault(sb, [FIND_GROUP, 'readFile:/etc/group']);
        expect(group.result.metadata.found).toBe(ZERO);
      },
    ),
    scenarioOf('maps a raw command path stat failure', async ({ root }): Promise<void> => {
      harness.addFault('stat', root);
      await expect(resolveCommandPaths(
        [root],
        root,
        ONE,
      )).rejects.toMatchObject({ code: 'access' });
    }),
  ),
];

export const SCENARIO_GROUPS: readonly (readonly [string, readonly Scenario[]])[] = GROUPS;
