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
} from './tool-fault-mapping-harness.js';
import {
  magic0,
  magic1,
  magic10,
  magic30,
} from '../magic-numbers.js';
import {
  pathExists,
  runSpec,
} from '../helpers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { pipeTool } from '../../src/tools/pipe.js';
import { readlinkTool } from '../../src/tools/readlink.js';
import { rmdirTool } from '../../src/tools/rmdir.js';
import { rmTool } from '../../src/tools/rm.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { teeTool } from '../../src/tools/tee.js';
import type { ToolResult } from '../../src/core/types.js';

const canonicalCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await harness.put(root, 'regular.txt');
  const canonical = await harness.runFault(readlinkTool, { mode: 'canonical', paths: ['regular.txt'] }, sb, {
    code: 'ENOENT',
    op: 'realpath',
    path: 'regular.txt',
  });
  expect(canonical.result.stdout.toString().trim()).toBe(path.join(root, 'regular.txt'));
  const linkCount: number = magic30 + magic10;
  const links: { readonly index: number; readonly target: string }[] = [];
  for (let index: number = linkCount - magic1; index >= magic0; index -= magic1) {
    const previous: number = index + magic1;
    links.push({ index, target: previous === linkCount ? 'missing-end' : `s${previous}` });
  }
  await eachSequential(
    links,
    async (link: DeepReadonly<{ readonly index: number; readonly target: string }>): Promise<void> => {
      await fs.symlink(link.target, path.join(root, `s${link.index}`));
    },
  );
  await harness.fail(
    readlinkTool,
    { mode: 'canonical', paths: ['s0'] },
    sb,
    'io',
  );
};

const rmCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await harness.put(root, 'gone.txt');
  const forced = await harness.runFault(rmTool, { force: true, paths: ['gone.txt'] }, sb, {
    code: 'ENOENT',
    op: 'unlink',
    path: 'gone.txt',
  });
  expect(forced.result.metadata.removed).toEqual([]);
  await harness.put(root, 'locked.txt');
  await harness.fault(rmTool, { paths: ['locked.txt'] }, sb, {
    code: 'EACCES',
    op: 'unlink',
    path: 'locked.txt',
  });
};

const ignoreNonEmptyRmdir = async function ignoreNonEmptyRmdir(
  root: string,
  sb: DeepReadonly<Sandbox>,
): Promise<void> {
  await fs.mkdir(path.join(root, 'full'));
  const notDirectory = await harness.runFault(rmdirTool, { ignoreNonEmpty: true, paths: ['full'] }, sb, {
    code: 'ENOTDIR',
    op: 'rmdir',
    path: 'full',
  });
  expect(notDirectory.result.stdout.toString()).toContain("ignoring non-empty directory 'full'");
  const existing = await harness.runFault(rmdirTool, { ignoreNonEmpty: true, paths: ['full'] }, sb, {
    code: 'EEXIST',
    op: 'rmdir',
    path: 'full',
  });
  expect(existing.result.metadata.removed).toEqual([]);
  await harness.fault(rmdirTool, { paths: ['full'] }, sb, {
    code: 'EACCES',
    op: 'rmdir',
    path: 'full',
  });
};

const rmdirCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.mkdir(path.join(
    root,
    'p',
    'q',
  ), { recursive: true });
  const parents = await runSpec(
    rmdirTool,
    {
      parents: true,
      paths: ['p/q'],
      verbose: true,
    },
    sb,
  );
  expect(parents.result.stdout.toString()).toContain("rmdir: removing directory, 'p'");
  expect(await pathExists(path.join(root, 'p'))).toBe(false);
  await ignoreNonEmptyRmdir(root, sb);
};

const pipeStageCase = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const fakeRun: typeof teeTool.run = async (): Promise<ToolResult> => {
    await Promise.resolve();
    return { metadata: {}, stdout: Buffer.from('') };
  };
  const mutable: { run: typeof teeTool.run } = teeTool;
  const original: typeof teeTool.run = mutable.run;
  mutable.run = fakeRun;
  try {
    const result = await runSpec(
      pipeTool,
      { stages: [{ args: { content: 'x' }, tool: 'tee' }] },
      sb,
    );
    const stages: unknown[] = arrayOf(result.result.metadata.stages, 'stages');
    const first: Record<string, unknown> = recordOf(stages[magic0], 'stage');
    expect(numberOf(first.exitCode)).toBe(magic0);
  } finally {
    mutable.run = original;
  }
};

const scenarioOf = (name: string, run: (context: DeepReadonly<CaseContext>) => Promise<void>): Scenario => [name, run];

export const EXTRA_SCENARIOS_B: readonly Scenario[] = [
  scenarioOf('resolves a canonical file and rejects a 40-link chain', canonicalCase),
  scenarioOf('maps forced and failing rm unlinks', rmCase),
  scenarioOf('removes rmdir parents verbosely and ignores non-empty codes', rmdirCase),
  scenarioOf('defaults a pipe stage result without an exit code', pipeStageCase),
];
