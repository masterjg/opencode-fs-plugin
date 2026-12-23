import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { gunzipTool, gzipTool } from '../../src/tools/gzip.js';
import {
  harness,
  type Scenario,
} from './tool-fault-mapping-harness.js';
import {
  magic0,
  magic1,
} from '../magic-numbers.js';
import {
  namedKey70,
  namedKey74,
} from '../named-keys.js';
import {
  pathExists,
  runSpec,
} from '../helpers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { expectFiles } from './tool-fault-mapping-branches-dsl.js';
import { grepTool } from '../../src/tools/grep.js';
import type { Sandbox } from '../../src/core/sandbox.js';

const runGunzipStdout = async function runGunzipStdout(sb: DeepReadonly<Sandbox>): Promise<void> {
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
};

const scenarioOf = (name: string, run: (context: DeepReadonly<CaseContext>) => Promise<void>): Scenario => [name, run];

export const SCENARIOS_A: readonly Scenario[] = [
  scenarioOf('maps grep resolve failures and the silent flag', async ({ sb }): Promise<void> => {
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
  }),
  scenarioOf(
    'skips unreadable grep targets with and without the silent flag',
    async ({ root, sb }): Promise<void> => {
      await harness.files(root, { [namedKey70]: 'hit\n', [namedKey74]: 'hit\n' });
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
  ),
  scenarioOf(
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
  ),
  scenarioOf(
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
      await runGunzipStdout(sb);
      await harness.fault(gunzipTool, { paths: ['src.txt.gz'] }, sb, {
        code: 'EACCES',
        op: 'readFile',
        path: 'src.txt.gz',
      });
    },
  ),
];
