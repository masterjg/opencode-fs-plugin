import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type {
  BeforeHook,
  CheckHook,
} from '../json-cases.js';
import {
  defineBatchSuite,
  expectSymlink,
  fileHook,
  sandboxSetup,
  writeHook,
} from './batch1-suite.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';

const uid: number = process.getuid?.() ?? mv('magic0');
const gid: number = process.getgid?.() ?? mv('magic0');
const OWNER_PREFIX: string = 'fs-batch1-owner-';

/** Creates an empty sandbox. */
const setup = sandboxSetup(OWNER_PREFIX);

const Q1: string = `
{"title":"owner and dd cases","cases":[{"input":{"gid":{"$value":0},"paths":["dir"],"recursive":true,\
"uid":{"$value":1}},"name":"changes owner and group recursively","tool":"chown",\
"expect":{"before":{"$before":0},"check":{"$check":0}}},{"input":{"paths":["file"],"user":{"$value":2}},\
"name":"uses names and preserves the missing id","tool":"chown","expect":{"before":{"$before":1},\
"metadata":{"gid":null,"uid":{"$value":1}}}},{"input":{"group":{"$value":3},"noDereference":true,\
"paths":["link"]},"name":"handles symlinks without dereferencing","tool":"chown",\
"expect":{"before":{"$before":2},"check":{"$check":1},"metadata":{"changed":{"$value":4}}}},\
{"input":{"paths":["file"]},"name":"rejects a missing user and group","tool":"chown","expect":"invalid"},\
{"input":{"paths":["file"],"uid":{"$value":4},"user":"x"},"name":"rejects a user with a numeric uid",\
"tool":"chown","expect":"invalid"},{"input":{"gid":{"$value":4},"group":"x","paths":["file"]},\
"name":"rejects a group with a numeric gid","tool":"chown","expect":"invalid"},{"input":{"paths":[".",\
"a"]},"name":"fsyncs files and directories","tool":"sync","expect":{"before":{"$before":3},\
"metadata":{"synced":{"$value":5}}}}]}
`;
const seedTree = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.mkdir(path.join(root, 'dir/sub'), { recursive: true });
  await fileHook('dir/a', 'a')({ root, sb });
  await fileHook('dir/sub/b', 'b')({ root, sb });
};
const seedFile = writeHook({ file: 'x' });
const seedLink = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await writeHook({ file: 'x' })({ root, sb });
  await fs.symlink('file', path.join(root, 'link'));
};
const seedA = fileHook('a', 'a');
const Q1B: readonly BeforeHook[] = [
  seedTree,
  seedFile,
  seedLink,
  seedA,
];
const Q1C: readonly CheckHook[] = [
  async (result, { root }): Promise<void> => {
    const stats: Awaited<ReturnType<typeof fs.stat>> = await fs.stat(path.join(root, 'dir/sub/b'));
    expect(Number(result.result.metadata.changed)).toBeGreaterThanOrEqual(mv('magic4'));
    expect(stats.uid).toBe(uid);
    expect(stats.gid).toBe(gid);
  },
  async (result, { root }): Promise<void> => {
    expect(result).toBeDefined();
    await expectSymlink(path.join(root, 'link'));
  },
];
const Q1V: readonly unknown[] = [
  ...[...[gid, uid], ...[String(uid)]],
  ...[...[String(gid), mv('magic1')], ...[mv('magic2')]],
];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
