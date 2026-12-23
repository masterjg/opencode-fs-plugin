import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as path from 'node:path';
import {
  arrayOf,
  numberOf,
  recordOf,
} from '../values.js';
import { defineScenarioGroups, installFaultRuntime } from './tool-fault-mapping-support.js';
import { expect, vi } from 'vitest';
import { harness, type Scenario } from './tool-fault-mapping-harness.js';
import {
  magic0,
  magic1,
  magic10,
  magic30,
} from '../magic-numbers.js';
import { pathExists, runSpec } from '../helpers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { lsTool } from '../../src/tools/ls.js';
import { makeFifo } from './tool-fault-mapping-fixtures.js';
import { mkdirTool } from '../../src/tools/mkdir.js';
import { mktempTool } from '../../src/tools/mktemp.js';
import { mountpointTool } from '../../src/tools/mountpoint.js';
import { mvTool } from '../../src/tools/mv.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { readlinkTool } from '../../src/tools/readlink.js';
import { rmdirTool } from '../../src/tools/rmdir.js';
import { rmTool } from '../../src/tools/rm.js';
import { teeTool } from '../../src/tools/tee.js';
import type { ToolResult } from '../../src/core/types.js';

type FsModule = typeof fs;

vi.mock('node:fs/promises', async (importOriginal: <T = unknown>() => Promise<T>): Promise<FsModule> => {
  const { wrapFs } = await import('./fault-proxy.js');
  const actual: FsModule = await importOriginal<FsModule>();
  return wrapFs(actual);
});

installFaultRuntime();

const versionCases: readonly (readonly [string, readonly string[]])[] = [
  ['a1', ['a', 'a1']],
  ['a1', ['a1', 'a']],
  ['a01', ['a1', 'a01']],
];

const versionSortCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await eachSequential([
    'a',
    'a1',
    'a01',
  ], async (name: string): Promise<void> => {
    await harness.put(root, name);
  });
  await eachSequential(versionCases, async ([expected, value]): Promise<void> => {
    const sorted = await harness.runFault(lsTool, { paths: ['.'], versionSort: true }, sb, {
      op: 'readdir',
      path: root,
      value,
    });
    expect(sorted.result.stdout.toString()).toContain(expected);
  });
  const inode = await runSpec(
    lsTool,
    {
      inode: true,
      long: true,
      paths: ['a'],
    },
    sb,
  );
  expect(inode.result.stdout.toString()).toMatch(/^\d+ /u);
};

const fifoAndSocketCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await makeFifo(path.join(root, 'fifo'));
  const server: net.Server = net.createServer();
  const socket: string = path.join(root, 'sock');
  await new Promise<void>((resolve: () => void): void => {
    server.listen(socket, (): void => {
      resolve();
    });
  });
  try {
    const listing = await runSpec(
      lsTool,
      { classify: true, paths: ['.'] },
      sb,
    );
    expect(listing.result.stdout.toString()).toContain('fifo|');
    expect(listing.result.stdout.toString()).toContain('sock=');
  } finally {
    await new Promise<void>((resolve: () => void): void => {
      server.close((): void => {
        resolve();
      });
    });
  }
};

const mkdirMktempCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await harness.fault(mkdirTool, { path: 'newdir' }, sb, {
    code: 'EACCES',
    op: 'lstat',
    path: 'newdir',
  });
  await harness.put(root, 'mount.txt');
  await harness.fault(mktempTool, { template: 'tmp.XXX', tmpdir: 'tmpl' }, sb, {
    code: 'EACCES',
    op: 'mkdir',
    path: 'tmpl',
  });
  await harness.fault(mountpointTool, { paths: ['mount.txt'] }, sb, {
    code: 'EACCES',
    op: 'stat',
    path: 'mount.txt',
  });
};

const mvCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const loop: string = path.join(root, 'loop');
  await fs.symlink('loop', loop);
  await harness.fail(
    mvTool,
    { destination: 'out', source: 'loop' },
    sb,
  );
  await harness.put(root, 'src.txt');
  await harness.fault(mvTool, { destination: 'dest.txt', source: 'src.txt' }, sb, {
    code: 'EACCES',
    op: 'lstat',
    path: 'dest.txt',
  });
  await harness.put(root, 'target.txt');
  await harness.fault(mvTool, { destination: 'target.txt', source: 'src.txt' }, sb, {
    code: 'EACCES',
    op: 'lstat',
    path: 'target.txt',
    skip: magic1,
  });
};

const readlinkFailuresCase = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await harness.put(root, 'plain.txt');
  await harness.fault(readlinkTool, { paths: ['plain.txt'] }, sb, {
    code: 'EACCES',
    op: 'readlink',
    path: 'plain.txt',
  });
  await fs.symlink('b', path.join(root, 'a'));
  await fs.symlink('a', path.join(root, 'b'));
  await harness.fail(
    readlinkTool,
    { mode: 'existing', paths: ['a'] },
    sb,
  );
};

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
const SCENARIO_LIST: readonly Scenario[] = [
  scenarioOf('sorts version names in both chunk directions and lists inodes', versionSortCase),
  scenarioOf('classifies fifo and socket entries', fifoAndSocketCase),
  scenarioOf('maps mkdir, mktemp and mountpoint failures', mkdirMktempCase),
  scenarioOf('maps mv referent and destination stat failures', mvCase),
  scenarioOf('maps raw and existing readlink failures', readlinkFailuresCase),
  scenarioOf('resolves a canonical file and rejects a 40-link chain', canonicalCase),
  scenarioOf('maps forced and failing rm unlinks', rmCase),
  scenarioOf('removes rmdir parents verbosely and ignores non-empty codes', rmdirCase),
  scenarioOf('defaults a pipe stage result without an exit code', pipeStageCase),
];
const SCENARIO_GROUPS: (readonly [string, readonly Scenario[]])[] = [['tool branch coverage', SCENARIO_LIST]];

defineScenarioGroups(SCENARIO_GROUPS);
