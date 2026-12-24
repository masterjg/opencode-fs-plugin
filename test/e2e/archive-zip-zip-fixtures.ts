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
  EIGHT,
  ONE,
  SIX,
  SIXTEEN,
  ZERO,
} from '../../src/core/numbers.js';
import {
  rejectCall,
  runCall,
  seed,
} from './archive-common.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { pathExists } from '../helpers.js';

type Body = (fixture: Context) => Promise<void>;

/** Rejects a zip with a corrupt central directory. */
export const zipCorruptFixture: Body = async context => {
  const { root, sb } = context;
  const good: Buffer = await zipBytes(context, 'good.zip');
  const at: number = endOfCentralDirectory(good) + SIXTEEN;
  await expectUnzipIo(
    { root, sb },
    'corrupt.zip',
    patched(
      good,
      good.readUInt32LE(at),
      ZERO,
    ),
    { mode: 'list' },
  );
};

/** Extracts a zip with an empty member name. */
export const zipEmptyFixture: Body = async ({ root, sb }) => {
  await fs.writeFile(path.join(root, 'empty.zip'), emptyNameZip());
  const result = await runCall(sb, [unzipTool, { archive: 'empty.zip', directory: 'out' }]);
  expect(result.result.metadata.members).toEqual([]);
  expect(await pathExists(path.join(root, 'out'))).toBe(true);
};

/** Rejects an encrypted zip entry. */
export const zipEncryptedFixture: Body = async function zipEncryptedFixture(context: Context): Promise<void> {
  const root: string = context.root;
  const { sb } = context;
  const plain: Buffer = await zipBytes(context, 'plain.zip');
  const encrypted: Buffer = patched(
    patched(
      plain,
      SIX,
      ONE,
    ),
    plain.readUInt32LE(endOfCentralDirectory(plain) + SIXTEEN) + EIGHT,
    ONE,
  );
  await expectUnzipIo(
    { root, sb },
    'encrypted.zip',
    encrypted,
    { directory: 'out' },
  );
};

const prepareOverwrite: Body = async fixture => {
  await seed({ files: { alpha: 'a' }, root: fixture.root });
  await runCall(fixture.sb, [zipTool, { archive: 'a.zip', paths: ['alpha'] }]);
  await fs.mkdir(path.join(fixture.root, 'out'), { recursive: true });
  await fs.writeFile(path.join(fixture.root, 'out/alpha'), 'old');
  await rejectCall(fixture.sb, {
    call: [unzipTool, { archive: 'a.zip', directory: 'out' }],
    code: 'exists',
  });
};

const verifyOverwrite: (fixture: Context, ...rest: readonly string[]) => Promise<void> = async fixture => {
  await runCall(fixture.sb, [unzipTool, {
    archive: 'a.zip',
    directory: 'out',
    overwrite: true,
  }]);
  expect(await fs.readFile(path.join(fixture.root, 'out/alpha'), 'utf8')).toBe('a');
  const options = {
    archive: 'a.zip',
    directory: 'out',
    noOverwrite: true,
  };
  await runCall(fixture.sb, [unzipTool, options]);
};

/** Honors overwrite and noOverwrite flags. */
export const zipOverwriteFixture: Body = async fixture => {
  await eachSequential([prepareOverwrite, verifyOverwrite], async (step: Body): Promise<void> => {
    await step(fixture);
  });
};
