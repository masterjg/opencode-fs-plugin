import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import {
  magic0,
  magic0o100000,
  magic0o100666,
  magic0o100777,
  magic0o600,
  magic0o644,
  magic0o666,
  magic0o755,
  magic0o777,
} from '../magic-numbers.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { tarTool } from '../../src/tools/tar.js';

const CPIO_UMASK_MEMBERS: readonly support.Member[] = [
  {
    data: Buffer.from('x'),
    mode: magic0o100666,
    name: 'file666',
  },
  {
    data: Buffer.from('x'),
    mode: magic0o100777,
    name: 'file777',
  },
  {
    data: Buffer.from('x'),
    mode: magic0o100000,
    name: 'file000',
  },
];

const CPIO_UMASK_MODES: readonly (readonly [string, number])[] = [
  ['file666', magic0o644],
  ['file777', magic0o755],
  ['file000', magic0],
];

const TAR_UMASK_MODES: readonly (readonly [string, number])[] = [
  ['file0', magic0o644],
  ['file1', magic0o755],
  ['file2', magic0],
];

/**
 * Extracts cpio members and checks umask-applied modes.
 *
 * @param fixture - Archive fixture.
 * @returns Resolves once modes are asserted.
 */
export const cpioUmaskTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await support.writeArchive(
    root,
    'umask.cpio',
    support.encodeCpio(CPIO_UMASK_MEMBERS),
  );
  await support.run(
    cpioTool,
    {
      archive: 'umask.cpio',
      directory: 'cpio-out',
      mode: 'extract',
    },
    sb,
  );
  await support.modes(
    root,
    'cpio-out',
    CPIO_UMASK_MODES,
  );
};

/**
 * Extracts tar members and checks umask-applied modes.
 *
 * @param fixture - Archive fixture.
 * @returns Resolves once modes are asserted.
 */
export const tarUmaskTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await support.writeArchive(
    root,
    'umask.tar',
    support.tarModeArchive([
      magic0o666,
      magic0o777,
      magic0,
    ]),
  );
  await support.run(
    tarTool,
    {
      archive: 'umask.tar',
      directory: 'tar-out',
      mode: 'extract',
    },
    sb,
  );
  await support.modes(
    root,
    'tar-out',
    TAR_UMASK_MODES,
  );
};

/**
 * Checks tar extraction modes through an open handle.
 *
 * @param fixture - Archive fixture.
 * @returns Resolves once modes are asserted.
 */
export const tarHandleModeTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await fs.writeFile(path.join(root, 'file'), 'new');
  await fs.chmod(path.join(root, 'file'), magic0o666);
  await support.run(
    tarTool,
    {
      archive: 'handle.tar',
      mode: 'create',
      paths: ['file'],
    },
    sb,
  );
  await fs.mkdir(path.join(root, 'out'));
  await fs.writeFile(path.join(root, 'out/file'), 'old');
  await fs.chmod(path.join(root, 'out/file'), magic0o600);
  await support.run(
    tarTool,
    {
      archive: 'handle.tar',
      directory: 'out',
      mode: 'extract',
    },
    sb,
  );
  await support.file(path.join(root, 'out/file'), 'new');
  await support.mode(path.join(root, 'out/file'), magic0o644);
};

/**
 * Checks zip extraction modes through an open handle.
 *
 * @param fixture - Archive fixture.
 * @returns Resolves once modes are asserted.
 */
export const zipHandleModeTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await fs.writeFile(path.join(root, 'zfile'), 'zip-new');
  await fs.chmod(path.join(root, 'zfile'), magic0o666);
  await support.run(
    zipTool,
    { archive: 'handle.zip', paths: ['zfile'] },
    sb,
  );
  await fs.writeFile(path.join(root, 'out/zfile'), 'zip-old');
  await fs.chmod(path.join(root, 'out/zfile'), magic0o600);
  await support.run(
    unzipTool,
    {
      archive: 'handle.zip',
      directory: 'out',
      overwrite: true,
    },
    sb,
  );
  await support.file(path.join(root, 'out/zfile'), 'zip-new');
  await support.mode(path.join(root, 'out/zfile'), magic0o644);
};
