import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { tarTool } from '../../src/tools/tar.js';

const seedExternalTar = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const {
    root,
    outside,
    sb,
  } = fixture;
  await support.run(
    tarTool,
    {
      archive: 'real.tar',
      input: 'x',
      member: 'file',
      mode: 'create',
    },
    sb,
  );
  await support.externalArchive(
    root,
    outside,
    'real.tar',
  );
};

const deniedTarReads = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const {
    root,
    outside,
    sb,
  } = fixture;
  support.external(await support.deniedRun(
    tarTool,
    { archive: 'archive.tar', mode: 'list' },
    sb,
  ), outside);
  support.external(
    await support.deniedRun(
      tarTool,
      {
        archive: 'archive.tar',
        directory: 'out',
        mode: 'extract',
      },
      sb,
    ),
    outside,
  );
  await support.missing(path.join(root, 'out/file'));
};

/** Tests gating tar list and extract on the resolved archive target. */
export const tarListTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  await seedExternalTar(fixture);
  await deniedTarReads(fixture);
};

/** Tests gating unzip list on the resolved archive target. */
export const unzipListTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const {
    root,
    outside,
    sb,
  } = fixture;
  await support.run(
    zipTool,
    {
      archive: 'real.zip',
      input: 'x',
      member: 'file',
    },
    sb,
  );
  await support.externalArchive(
    root,
    outside,
    'real.zip',
  );
  support.external(await support.deniedRun(
    unzipTool,
    { archive: 'archive.zip', mode: 'list' },
    sb,
  ), outside);
};

/** Tests rejecting a child symlink that stays inside the sandbox. */
export const childSymlinkTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await support.run(
    cpioTool,
    {
      archive: 'inside.cpio',
      input: 'x',
      member: 'dir/file',
      mode: 'create',
    },
    sb,
  );
  await fs.mkdir(path.join(root, 'inside-target'));
  await support.trap(
    root,
    path.join(root, 'inside-target'),
    'dir',
  );
  await support.run(
    cpioTool,
    {
      archive: 'inside.cpio',
      directory: 'out',
      mode: 'extract',
    },
    sb,
    'archive',
  );
  await support.missing(path.join(root, 'inside-target/file'));
};

const seedCpioTargets = async (
  fixture: DeepReadonly<support.Fixture>,
  outsideTarget: string,
): Promise<void> => {
  const { root } = fixture;
  await support.symlinkArchive(
    root,
    'absolute.cpio',
    'link',
    'link/pwn',
    outsideTarget,
  );
  await support.symlinkArchive(
    root,
    'traverse.cpio',
    'link',
    'link/pwn',
    '../../pwn',
  );
  await support.symlinkArchive(
    root,
    'empty-link.cpio',
    'link',
    'link/pwn',
    '',
  );
};

const assertRejectedArchive = async (
  fixture: DeepReadonly<support.Fixture>,
  archiveName: string,
  missingPath: string,
): Promise<void> => {
  await support.run(
    cpioTool,
    {
      archive: archiveName,
      directory: 'out',
      mode: 'extract',
    },
    fixture.sb,
    'archive',
  );
  await support.missing(missingPath);
};

/** Tests rejecting absolute and traversing cpio symlink targets. */
export const cpioTargetsTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const outsideTarget: string = path.join(fixture.outside, 'pwn');
  await seedCpioTargets(fixture, outsideTarget);
  await assertRejectedArchive(
    fixture,
    'empty-link.cpio',
    path.join(fixture.root, 'out/link'),
  );
  await assertRejectedArchive(
    fixture,
    'absolute.cpio',
    outsideTarget,
  );
  await assertRejectedArchive(
    fixture,
    'traverse.cpio',
    path.join(fixture.outside, 'pwn'),
  );
};
