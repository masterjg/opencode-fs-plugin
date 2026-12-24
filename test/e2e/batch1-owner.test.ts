import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { BeforeHook, CheckHook } from '../case-builder.js';
import {
  defineBatchSuite,
  expectSymlink,
  fileHook,
  sandboxSetup,
  writeHook,
} from './batch1-suite.js';
import {
  FIVE,
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';

const uid: number = process.getuid?.() ?? ZERO;
const gid: number = process.getgid?.() ?? ZERO;
const OWNER_PREFIX: string = 'fs-batch1-owner-';

/** Creates an empty sandbox. */
const setup = sandboxSetup(OWNER_PREFIX);

const Q1: unknown = fixtureSuite('owner and dd cases', [
  {
    expect: stateExpect({ before: ZERO, check: ZERO }),
    input: {
      gid: hookValue(ZERO),
      paths: ['dir'],
      recursive: true,
      uid: hookValue(ONE),
    },
    name: 'changes owner and group recursively',
    tool: 'chown',
  },
  {
    expect: stateExpect({
      before: ONE,
      metadata: { gid: null, uid: hookValue(ONE) },
    }),
    input: { paths: ['file'], user: hookValue(TWO) },
    name: 'uses names and preserves the missing id',
    tool: 'chown',
  },
  {
    expect: stateExpect({
      before: TWO,
      check: ONE,
      metadata: { changed: hookValue(FOUR) },
    }),
    input: {
      group: hookValue(THREE),
      noDereference: true,
      paths: ['link'],
    },
    name: 'handles symlinks without dereferencing',
    tool: 'chown',
  },
  {
    expect: 'invalid',
    input: { paths: ['file'] },
    name: 'rejects a missing user and group',
    tool: 'chown',
  },
  {
    expect: 'invalid',
    input: {
      paths: ['file'],
      uid: hookValue(FOUR),
      user: 'x',
    },
    name: 'rejects a user with a numeric uid',
    tool: 'chown',
  },
  {
    expect: 'invalid',
    input: {
      gid: hookValue(FOUR),
      group: 'x',
      paths: ['file'],
    },
    name: 'rejects a group with a numeric gid',
    tool: 'chown',
  },
  {
    expect: stateExpect({ before: THREE, metadata: { synced: hookValue(FIVE) } }),
    input: { paths: ['.', 'a'] },
    name: 'fsyncs files and directories',
    tool: 'sync',
  },
]);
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
    expect(Number(result.result.metadata.changed)).toBeGreaterThanOrEqual(FOUR);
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
  ...[...[String(gid), ONE], ...[TWO]],
];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
