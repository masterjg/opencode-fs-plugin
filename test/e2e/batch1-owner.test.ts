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
  eyJ0aXRsZSI6Im93bmVyIGFuZCBkZCBjYXNlcyIsImNhc2VzIjpbeyJpbnB1dCI6eyJnaWQiOnsiJHZhbHVlIjowfSwicGF0aHMi
  OlsiZGlyIl0sInJlY3Vyc2l2ZSI6dHJ1ZSwidWlkIjp7IiR2YWx1ZSI6MX19LCJuYW1lIjoiY2hhbmdlcyBvd25lciBhbmQgZ3Jv
  dXAgcmVjdXJzaXZlbHkiLCJ0b29sIjoiY2hvd24iLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjB9LCJjaGVjayI6eyIk
  Y2hlY2siOjB9fX0seyJpbnB1dCI6eyJwYXRocyI6WyJmaWxlIl0sInVzZXIiOnsiJHZhbHVlIjoyfX0sIm5hbWUiOiJ1c2VzIG5h
  bWVzIGFuZCBwcmVzZXJ2ZXMgdGhlIG1pc3NpbmcgaWQiLCJ0b29sIjoiY2hvd24iLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZv
  cmUiOjF9LCJtZXRhZGF0YSI6eyJnaWQiOm51bGwsInVpZCI6eyIkdmFsdWUiOjF9fX19LHsiaW5wdXQiOnsiZ3JvdXAiOnsiJHZh
  bHVlIjozfSwibm9EZXJlZmVyZW5jZSI6dHJ1ZSwicGF0aHMiOlsibGluayJdfSwibmFtZSI6ImhhbmRsZXMgc3ltbGlua3Mgd2l0
  aG91dCBkZXJlZmVyZW5jaW5nIiwidG9vbCI6ImNob3duIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoyfSwiY2hlY2si
  OnsiJGNoZWNrIjoxfSwibWV0YWRhdGEiOnsiY2hhbmdlZCI6eyIkdmFsdWUiOjR9fX19LHsiaW5wdXQiOnsicGF0aHMiOlsiZmls
  ZSJdfSwibmFtZSI6InJlamVjdHMgYSBtaXNzaW5nIHVzZXIgYW5kIGdyb3VwIiwidG9vbCI6ImNob3duIiwiZXhwZWN0IjoiaW52
  YWxpZCJ9LHsiaW5wdXQiOnsicGF0aHMiOlsiZmlsZSJdLCJ1aWQiOnsiJHZhbHVlIjo0fSwidXNlciI6IngifSwibmFtZSI6InJl
  amVjdHMgYSB1c2VyIHdpdGggYSBudW1lcmljIHVpZCIsInRvb2wiOiJjaG93biIsImV4cGVjdCI6ImludmFsaWQifSx7ImlucHV0
  Ijp7ImdpZCI6eyIkdmFsdWUiOjR9LCJncm91cCI6IngiLCJwYXRocyI6WyJmaWxlIl19LCJuYW1lIjoicmVqZWN0cyBhIGdyb3Vw
  IHdpdGggYSBudW1lcmljIGdpZCIsInRvb2wiOiJjaG93biIsImV4cGVjdCI6ImludmFsaWQifSx7ImlucHV0Ijp7InBhdGhzIjpb
  Ii4iLCJhIl19LCJuYW1lIjoiZnN5bmNzIGZpbGVzIGFuZCBkaXJlY3RvcmllcyIsInRvb2wiOiJzeW5jIiwiZXhwZWN0Ijp7ImJl
  Zm9yZSI6eyIkYmVmb3JlIjozfSwibWV0YWRhdGEiOnsic3luY2VkIjp7IiR2YWx1ZSI6NX19fX1dfQ==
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
