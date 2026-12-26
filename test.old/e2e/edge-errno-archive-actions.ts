import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CheckFn,
  failer,
  type Hook,
  runnerFor,
  seed,
} from './edge-support.js';
import { type Entry as CpioEntry, encode as encodeCpio } from '../../src/tools/cpio-format.js';
import { OCTAL_120777, OCTAL_600 } from '../../src/core/numbers-base.js';
import { arTool } from '../../src/tools/ar.js';
import { cpioTool } from '../../src/tools/cpio.js';
import { expect } from 'vitest';
import { runtimeCleanups } from '../setup-runtime.js';
import { withProperty } from '../values.js';
import { ZERO } from '../../src/core/numbers.js';

const CPIO_LONG_SIZE: number = 5000;
const runCpio = runnerFor(cpioTool);

const LONG_CPIO_ENTRIES: readonly CpioEntry[] = [
  {
    ...{ data: Buffer.from('a'.repeat(CPIO_LONG_SIZE)), gid: ZERO },
    ...{ mode: OCTAL_120777, mtime: ZERO },
    ...{ name: 'link', uid: ZERO },
  },
];

/** Seeds the archive read-failure fixture. */
export const archiveBefore: Hook = async function archiveBefore({ root, sb }): Promise<void> {
  const seedFile: string = path.join(root, 'a');
  await fs.writeFile(seedFile, 'x');
  await seed(root, { dir: null, ...withProperty('a\\b', 'payload') });
  await failer(sb, 'not-file')(arTool, { archive: 'dir', mode: 'list' });
  await failer(sb, 'not-file')(cpioTool, { archive: 'dir', mode: 'list' });
};

/** Runs the archive read, member and extraction failure checks. */
export const archiveCheck: CheckFn = async (result, { root, sb }): Promise<void> => {
  expect(result).toBeDefined();
  await seed(root, { secret: 'x' });
  const secret: string = path.join(root, 'secret');
  runtimeCleanups().push(async (): Promise<void> => {
    await fs.chmod(secret, OCTAL_600);
  });
  await fs.chmod(secret, ZERO);
  const createSecret = { ...{ archive: 'secret.ar', mode: 'create' }, ...{ paths: ['secret'] } };
  await failer(sb, 'access')(arTool, createSecret);
  await fs.chmod(secret, OCTAL_600);
  await fs.writeFile(path.join(root, 'long.cpio'), encodeCpio(LONG_CPIO_ENTRIES));
  const nested = { ...{ archive: 'nested.cpio', mode: 'create' }, ...{ paths: ['a\\b'] } };
  await runCpio(sb, nested);
  await failer(sb, 'exists')(arTool, { archive: 'nested.ar', mode: 'extract' });
  await failer(sb, 'exists')(cpioTool, { archive: 'nested.cpio', mode: 'extract' });
  await failer(sb, 'io')(cpioTool, { archive: 'long.cpio', mode: 'extract' });
};
