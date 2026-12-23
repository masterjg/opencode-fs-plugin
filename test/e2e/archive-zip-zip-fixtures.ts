import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Context,
  emptyNameZip,
  endOfCentralDirectory,
  expectUnzipIo,
  patched,
  zipBytes,
} from './archive-zip-build.js';
import {
  magic0,
  magic0x01,
  magic16,
  magic6,
  magic8,
} from '../magic-numbers.js';
import {
  pathExists,
  runSpec,
} from '../helpers.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { expect } from 'vitest';
import { seedCreate } from './archive-common.js';

/** Rejects a zip with a corrupt central directory. */
export const zipCorruptFixture = async ({ root, sb }: Context): Promise<void> => {
  const good: Buffer = await zipBytes(
    root,
    sb,
    'good.zip',
  );
  await expectUnzipIo(
    { root, sb },
    'corrupt.zip',
    patched(
      good,
      good.readUInt32LE(endOfCentralDirectory(good) + magic16),
      magic0,
    ),
    { mode: 'list' },
  );
};

/** Extracts a zip with an empty member name. */
export const zipEmptyFixture = async ({ root, sb }: Context): Promise<void> => {
  await fs.writeFile(path.join(root, 'empty.zip'), emptyNameZip());
  const result = await runSpec(
    unzipTool,
    { archive: 'empty.zip', directory: 'out' },
    sb,
  );
  expect(result.result.metadata.members).toEqual([]);
  expect(await pathExists(path.join(root, 'out'))).toBe(true);
};

/** Rejects an encrypted zip entry. */
export const zipEncryptedFixture = async ({ root, sb }: Context): Promise<void> => {
  const plain: Buffer = await zipBytes(
    root,
    sb,
    'plain.zip',
  );
  const flags: number = plain.readUInt32LE(endOfCentralDirectory(plain) + magic16) + magic8;
  const encrypted: Buffer = patched(
    patched(
      plain,
      magic6,
      magic0x01,
    ),
    flags,
    magic0x01,
  );
  await expectUnzipIo(
    { root, sb },
    'encrypted.zip',
    encrypted,
    { directory: 'out' },
  );
};

const prepareOverwrite = async (fixture: Context): Promise<void> => {
  const { root, sb } = fixture;
  await seedCreate(
    root,
    sb,
    { alpha: 'a' },
    { input: { archive: 'a.zip', paths: ['alpha'] }, spec: zipTool },
  );
  await fs.mkdir(path.join(root, 'out'), { recursive: true });
  await fs.writeFile(path.join(root, 'out/alpha'), 'old');
  await expect(runSpec(
    unzipTool,
    { archive: 'a.zip', directory: 'out' },
    sb,
  )).rejects.toMatchObject({
    code: 'exists',
  });
};

const verifyOverwrite = async (fixture: Context): Promise<void> => {
  const { root, sb } = fixture;
  await runSpec(
    unzipTool,
    {
      archive: 'a.zip',
      directory: 'out',
      overwrite: true,
    },
    sb,
  );
  expect(await fs.readFile(path.join(root, 'out/alpha'), 'utf8')).toBe('a');
  await runSpec(
    unzipTool,
    {
      archive: 'a.zip',
      directory: 'out',
      noOverwrite: true,
    },
    sb,
  );
};

/** Honors overwrite and noOverwrite flags. */
export const zipOverwriteFixture = async (fixture: Context): Promise<void> => {
  await prepareOverwrite(fixture);
  await verifyOverwrite(fixture);
};
