import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import {
  magic0,
  magic0o644,
  magic0o700,
  magic0o755,
  magic1,
} from '../magic-numbers.js';
import { chmodDirectoryNoFollow } from '../../src/core/safe-output.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { tarTool } from '../../src/tools/tar.js';
import { unzipTool } from '../../src/tools/zip.js';

/** Tests a tar symlink ancestor after strip-components canonicalization. */
export const stripAncestorTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const {
    root,
    outside,
    sb,
  } = fixture;
  await support.writeArchive(
    root,
    'strip.tar',
    await support.encode('tar', support.symlinkMembers('prefix')),
  );
  await support.trap(
    root,
    outside,
    'sub',
  );
  await support.run(
    tarTool,
    {
      archive: 'strip.tar',
      directory: 'out',
      mode: 'extract',
      stripComponents: magic1,
    },
    sb,
    'archive',
  );
  await support.missing(path.join(root, 'out/link'));
  await support.missing(path.join(outside, 'pwn'));
};

const prepareSymlinkArchives = async (root: string): Promise<void> => {
  await support.symlinkArchive(
    root,
    'canonical.cpio',
    'a/./link',
    'a/link/file',
    'sub',
  );
  await support.symlinkArchive(
    root,
    'duplicate.cpio',
    'link',
    'link',
    'sub',
  );
};

/** Tests canonical and duplicate archive symlink collisions. */
export const symlinkCollisionTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const {
    root,
    outside,
    sb,
  } = fixture;
  await prepareSymlinkArchives(root);
  await support.trap(
    root,
    outside,
    'sub',
  );
  await eachSequential(['canonical.cpio', 'duplicate.cpio'], async (archive): Promise<void> => {
    await support.run(
      cpioTool,
      {
        archive,
        directory: 'out',
        mode: 'extract',
      },
      sb,
      'archive',
    );
    await support.missing(path.join(root, 'out/link'));
  });
  await support.missing(path.join(outside, 'pwn'));
};

/** Tests safe ZIP defaults when Unix mode bits are absent. */
export const zipDefaultsTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  const members: readonly support.Member[] = [
    {
      data: Buffer.from('dos'),
      mode: magic0,
      name: 'dos.txt',
    },
    {
      directory: true,
      mode: magic0,
      name: 'dosdir/',
    },
  ];
  await support.writeArchive(
    root,
    'dos.zip',
    await support.encodeZip(members),
  );
  await support.run(
    unzipTool,
    { archive: 'dos.zip', directory: 'out' },
    sb,
  );
  await support.mode(path.join(root, 'out/dos.txt'), magic0o644);
  await support.mode(path.join(root, 'out/dosdir'), magic0o755);
  await support.file(path.join(root, 'out/dos.txt'), 'dos');
};

/** Tests that the directory helper never chmods a symlink target. */
export const dirLinkTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, outside } = fixture;
  const outsideDir: string = path.join(outside, 'mode-target');
  await fs.mkdir(outsideDir);
  await fs.chmod(outsideDir, magic0o700);
  await support.dirLink(path.join(root, 'dir-link'), outsideDir);
  await expect(chmodDirectoryNoFollow(path.join(root, 'dir-link'), magic0o755)).rejects.toBeInstanceOf(Error);
  await support.mode(outsideDir, magic0o700);
};
