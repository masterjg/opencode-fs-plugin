import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  harness,
  type Scenario,
  scenarioOf,
  valueFault,
} from './tool-fault-mapping-harness.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { lsTool } from '../../src/tools/ls.js';
import { makeFifo } from './tool-fault-mapping-fixtures.js';
import { mkdirTool } from '../../src/tools/mkdir.js';
import { mktempTool } from '../../src/tools/mktemp.js';
import { mountpointTool } from '../../src/tools/mountpoint.js';
import { mvTool } from '../../src/tools/mv.js';
import { readlinkTool } from '../../src/tools/readlink.js';
import { toolHarness } from './tool-fault-mapping-failures.js';
import { withSocket } from './fsutil-support.js';

const versionCases: readonly (readonly [string, readonly string[]])[] = [
  ['a1', ['a', 'a1']],
  ['a1', ['a1', 'a']],
  ['a01', ['a1', 'a01']],
];
const VERSION_NAMES: readonly string[] = [
  'a',
  'a1',
  'a01',
];
const LS_VERSION = { paths: ['.'], versionSort: true };
const LS_INODE = {
  inode: true,
  long: true,
  paths: ['a'],
};
const CLASSIFY_INPUT = { classify: true, paths: ['.'] };
const READLINK_EXISTING = { mode: 'existing', paths: ['a'] };
const MKNOD_INPUT = { path: 'newdir' };
const MKTEMP_INPUT = { template: 'tmp.XXX', tmpdir: 'tmpl' };
const MOUNT_INPUT = { paths: ['mount.txt'] };
const MV_LOOP = { destination: 'out', source: 'loop' };
const MV_DEST = { destination: 'dest.txt', source: 'src.txt' };
const MV_TARGET = { destination: 'target.txt', source: 'src.txt' };
const PLAIN_READLINK = { paths: ['plain.txt'] };

export const EXTRA_SCENARIOS_A: readonly Scenario[] = [
  scenarioOf('sorts version names in both chunk directions and lists inodes', async ({ root, sb }): Promise<void> => {
    await eachSequential(VERSION_NAMES, async (name: string): Promise<void> => {
      await harness.put(root, name);
    });
    await eachSequential(versionCases, async ([expected, value]): Promise<void> => {
      const sorted = await toolHarness(lsTool).value(sb, [
        LS_VERSION,
        valueFault(
          'readdir',
          root,
          value,
        ),
      ]);
      expect(sorted.result.stdout.toString()).toContain(expected);
    });
    const inode = await toolHarness(lsTool).run(sb, LS_INODE);
    expect(inode.result.stdout.toString()).toMatch(/^\d+ /u);
  }),
  scenarioOf('classifies fifo and socket entries', async ({ root, sb }): Promise<void> => {
    await makeFifo(path.join(root, 'fifo'));
    await withSocket(root, async (): Promise<void> => {
      const listing = await toolHarness(lsTool).run(sb, CLASSIFY_INPUT);
      expect(listing.result.stdout.toString()).toContain('fifo|');
      expect(listing.result.stdout.toString()).toContain('sock=');
    });
  }),
  scenarioOf('maps mkdir, mktemp and mountpoint failures', async ({ root, sb }): Promise<void> => {
    await toolHarness(mkdirTool).fail(sb, [[MKNOD_INPUT, 'lstat:newdir']]);
    await harness.put(root, 'mount.txt');
    await toolHarness(mktempTool).fail(sb, [[MKTEMP_INPUT, 'mkdir:tmpl']]);
    await toolHarness(mountpointTool).fail(sb, [[MOUNT_INPUT, 'stat:mount.txt']]);
  }),
  scenarioOf('maps mv referent and destination stat failures', async ({ root, sb }): Promise<void> => {
    const loop: string = path.join(root, 'loop');
    await fs.symlink('loop', loop);
    await toolHarness(mvTool).check(sb, [MV_LOOP, 'access']);
    await harness.put(root, 'src.txt');
    await toolHarness(mvTool).fail(sb, [[MV_DEST, 'lstat:dest.txt']]);
    await harness.put(root, 'target.txt');
    await toolHarness(mvTool).fail(sb, [[MV_TARGET, 'lstat:target.txt:EACCES:1']]);
  }),
  scenarioOf('maps raw and existing readlink failures', async ({ root, sb }): Promise<void> => {
    await harness.put(root, 'plain.txt');
    await toolHarness(readlinkTool).fail(sb, [[PLAIN_READLINK, 'readlink:plain.txt']]);
    await fs.symlink('b', path.join(root, 'a'));
    await fs.symlink('a', path.join(root, 'b'));
    await toolHarness(readlinkTool).check(sb, [READLINK_EXISTING, 'access']);
  }),
];
