import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { type Entry as CpioEntry, encode as encodeCpio } from '../../src/tools/cpio-format.js';
import {
  failAll,
  fails,
  seed,
} from './edge-support.js';
import {
  magic0,
  magic0o000,
  magic0o120777,
  magic0o600,
} from '../magic-numbers.js';
import { arTool } from '../../src/tools/ar.js';
import type { CaseContext } from '../cases.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { namedKey72 } from '../named-keys.js';
import { runSpec } from '../helpers.js';
import { runtimeCleanups } from '../setup-runtime.js';

const CPIO_LONG_SIZE: number = 5000;

const LONG_CPIO_ENTRIES: readonly CpioEntry[] = [
  {
    data: Buffer.from('a'.repeat(CPIO_LONG_SIZE)),
    gid: magic0,
    mode: magic0o120777,
    mtime: magic0,
    name: 'link',
    uid: magic0,
  },
];

/** Seeds the archive read-failure fixture. */
export const archiveBefore = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.writeFile(path.join(root, 'a'), 'x');
  await seed(root, {
    dir: null,
    [namedKey72]: 'payload',
  });
  await failAll(sb, [
    [
      arTool,
      { archive: 'dir', mode: 'list' },
      'not-file',
    ],
    [
      cpioTool,
      { archive: 'dir', mode: 'list' },
      'not-file',
    ],
  ]);
};

const secretAccessCheck = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await seed(root, { secret: 'x' });
  runtimeCleanups().push(async (): Promise<void> => {
    await fs.chmod(path.join(root, 'secret'), magic0o600);
  });
  await fs.chmod(path.join(root, 'secret'), magic0o000);
  await fails(
    arTool,
    {
      archive: 'secret.ar',
      mode: 'create',
      paths: ['secret'],
    },
    sb,
    'access',
  );
  await fs.chmod(path.join(root, 'secret'), magic0o600);
};

const rejectExtractFailures = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.writeFile(path.join(root, 'long.cpio'), encodeCpio(LONG_CPIO_ENTRIES));
  await runSpec(
    cpioTool,
    {
      archive: 'nested.cpio',
      mode: 'create',
      paths: ['a\\b'],
    },
    sb,
  );
  await failAll(sb, [
    [
      arTool,
      { archive: 'nested.ar', mode: 'extract' },
      'exists',
    ],
    [
      cpioTool,
      { archive: 'nested.cpio', mode: 'extract' },
      'exists',
    ],
    [
      cpioTool,
      { archive: 'long.cpio', mode: 'extract' },
      'io',
    ],
  ]);
};

/** Runs the archive read, member and extraction failure checks. */
export const archiveCheck = async (
  result: unknown,
  context: DeepReadonly<CaseContext>,
): Promise<void> => {
  expect(result).toBeDefined();
  await secretAccessCheck(context);
  await rejectExtractFailures(context);
};
