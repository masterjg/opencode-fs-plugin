import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  arrayOf,
  numberOf,
  recordOf,
} from '../values.js';
import {
  harness,
  type Scenario,
  scenarioList,
  scenarioOf,
} from './tool-fault-mapping-harness.js';
import {
  ONE,
  TEN,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { NUMBER_30 } from '../numbers.js';
import { pathExists } from '../helpers.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { readlinkTool } from '../../src/tools/readlink.js';
import { rmdirTool } from '../../src/tools/rmdir.js';
import { rmTool } from '../../src/tools/rm.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { teeTool } from '../../src/tools/tee.js';
import { toolHarness } from './tool-fault-mapping-failures.js';
import type { ToolResult } from '../../src/core/types.js';

const CANONICAL_INPUT = { mode: 'canonical', paths: ['regular.txt'] };
const CHAIN_INPUT = { mode: 'canonical', paths: ['s0'] };
const RM_FORCE = { force: true, paths: ['gone.txt'] };
const RMDIR_FULL = { ignoreNonEmpty: true, paths: ['full'] };
const RMDIR_PLAIN = { paths: ['full'] };
const PIPE_INPUT = { stages: [{ args: { content: 'x' }, tool: 'tee' }] };

const ignoreNonEmptyRmdir = async function ignoreNonEmptyRmdir(root: string, sb: DeepReadonly<Sandbox>): Promise<void> {
  await fs.mkdir(path.join(root, 'full'));
  const notDirectory = await toolHarness(rmdirTool).fault(sb, [RMDIR_FULL, 'rmdir:full:ENOTDIR']);
  expect(notDirectory.result.stdout.toString()).toContain("ignoring non-empty directory 'full'");
  const existing = await toolHarness(rmdirTool).fault(sb, [RMDIR_FULL, 'rmdir:full:EEXIST']);
  expect(existing.result.metadata.removed).toEqual([]);
  await toolHarness(rmdirTool).fail(sb, [[RMDIR_PLAIN, 'rmdir:full']]);
};

export const EXTRA_SCENARIOS_B: readonly Scenario[] = scenarioList(
  scenarioOf('resolves a canonical file and rejects a 40-link chain', async ({ root, sb }): Promise<void> => {
    await harness.put(root, 'regular.txt');
    const canonical = await toolHarness(readlinkTool).fault(sb, [CANONICAL_INPUT, 'realpath:regular.txt:ENOENT']);
    expect(canonical.result.stdout.toString().trim()).toBe(path.join(root, 'regular.txt'));
    const linkCount: number = NUMBER_30 + TEN;
    const links: { readonly index: number; readonly target: string }[] = [];
    for (let index: number = linkCount - ONE; index >= ZERO; index -= ONE) {
      const previous: number = index + ONE;
      links.push({ index, target: previous === linkCount ? 'missing-end' : `s${previous}` });
    }
    await eachSequential(links, async (link): Promise<void> => {
      await fs.symlink(link.target, path.join(root, `s${link.index}`));
    });
    await toolHarness(readlinkTool).check(sb, [CHAIN_INPUT, 'io']);
  }),
  scenarioOf('maps forced and failing rm unlinks', async ({ root, sb }): Promise<void> => {
    await harness.put(root, 'gone.txt');
    const forced = await toolHarness(rmTool).fault(sb, [RM_FORCE, 'unlink:gone.txt:ENOENT']);
    expect(forced.result.metadata.removed).toEqual([]);
    await harness.put(root, 'locked.txt');
    await toolHarness(rmTool).fail(sb, [[{ paths: ['locked.txt'] }, 'unlink:locked.txt']]);
  }),
  scenarioOf('removes rmdir parents verbosely and ignores non-empty codes', async ({ root, sb }): Promise<void> => {
    await fs.mkdir(path.join(root, 'p/q'), { recursive: true });
    const parentsInput = { ...{ parents: true, paths: ['p/q'] }, ...{ verbose: true } };
    const parents = await toolHarness(rmdirTool).run(sb, parentsInput);
    expect(parents.result.stdout.toString()).toContain("rmdir: removing directory, 'p'");
    expect(await pathExists(path.join(root, 'p'))).toBe(false);
    await ignoreNonEmptyRmdir(root, sb);
  }),
  scenarioOf('defaults a pipe stage result without an exit code', async ({ sb }): Promise<void> => {
    const fakeRun: typeof teeTool.run = async (): Promise<ToolResult> => {
      await Promise.resolve();
      return { metadata: {}, stdout: Buffer.from('') };
    };
    const mutable: { run: typeof teeTool.run } = teeTool;
    const original: typeof teeTool.run = mutable.run;
    mutable.run = fakeRun;
    try {
      const result = await toolHarness(pipeTool).run(sb, PIPE_INPUT);
      const stages: unknown[] = arrayOf(result.result.metadata.stages, 'stages');
      const first: Record<string, unknown> = recordOf(stages[ZERO], 'stage');
      expect(numberOf(first.exitCode)).toBe(ZERO);
    } finally {
      mutable.run = original;
    }
  }),
);
