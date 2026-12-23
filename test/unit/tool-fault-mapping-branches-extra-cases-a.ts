import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as path from 'node:path';
import {
  harness,
  type Scenario,
} from './tool-fault-mapping-harness.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { lsTool } from '../../src/tools/ls.js';
import { magic1 } from '../magic-numbers.js';
import { makeFifo } from './tool-fault-mapping-fixtures.js';
import { mkdirTool } from '../../src/tools/mkdir.js';
import { mktempTool } from '../../src/tools/mktemp.js';
import { mountpointTool } from '../../src/tools/mountpoint.js';
import { mvTool } from '../../src/tools/mv.js';
import { readlinkTool } from '../../src/tools/readlink.js';
import { runSpec } from '../helpers.js';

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

const scenarioOf = (name: string, run: (context: DeepReadonly<CaseContext>) => Promise<void>): Scenario => [name, run];

export const EXTRA_SCENARIOS_A: readonly Scenario[] = [
  scenarioOf('sorts version names in both chunk directions and lists inodes', versionSortCase),
  scenarioOf('classifies fifo and socket entries', fifoAndSocketCase),
  scenarioOf('maps mkdir, mktemp and mountpoint failures', mkdirMktempCase),
  scenarioOf('maps mv referent and destination stat failures', mvCase),
  scenarioOf('maps raw and existing readlink failures', readlinkFailuresCase),
];
