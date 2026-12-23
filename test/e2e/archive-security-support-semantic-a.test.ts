import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import {
  magic0,
  magic0o040300,
  magic0o040755,
  magic0o311,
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

support.defineArchiveTests([
  [
    'final semantic hardening',
    'rejects a tar symlink ancestor after strip-components canonicalization',
    async ({
      root,
      outside,
      sb,
    }: DeepReadonly<support.Fixture>): Promise<void> => {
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
    },
  ],
  [
    'final semantic hardening',
    'rejects canonical and duplicate archive symlink collisions',
    async ({
      root,
      outside,
      sb,
    }: DeepReadonly<support.Fixture>): Promise<void> => {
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
    },
  ],
  [
    'final semantic hardening',
    'applies safe ZIP defaults when Unix mode bits are absent',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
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
    },
  ],
  [
    'final semantic hardening',
    'applies only the last duplicate directory mode',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      const aliases: readonly (readonly [
        string,
        string,
        string,
      ])[] = [
        [
          'duplicate-dir.cpio',
          'out',
          'd',
        ],
        [
          'alias-dir.cpio',
          'alias-out',
          './d',
        ],
      ];
      await eachSequential(aliases, async ([
        archive,
        directory,
        alias,
      ]): Promise<void> => {
        const members: readonly support.Member[] = [
          {
            directory: true,
            mode: magic0o040300,
            name: 'd',
          },
          {
            directory: true,
            mode: magic0o040755,
            name: alias,
          },
        ];
        await support.writeArchive(
          root,
          archive,
          support.encodeCpio(members),
        );
        await support.run(
          cpioTool,
          {
            archive,
            directory,
            mode: 'extract',
          },
          sb,
        );
        await support.mode(path.join(
          root,
          directory,
          'd',
        ), magic0o755);
      });
    },
  ],
  [
    'final semantic hardening',
    'updates an existing unreadable directory mode',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      await support.writeArchive(
        root,
        'unreadable.cpio',
        support.encodeCpio([
          {
            directory: true,
            mode: magic0o040755,
            name: 'd',
          },
        ]),
      );
      await fs.mkdir(path.join(root, 'out/d'), { recursive: true });
      await fs.chmod(path.join(root, 'out/d'), magic0o311);
      await support.run(
        cpioTool,
        {
          archive: 'unreadable.cpio',
          directory: 'out',
          mode: 'extract',
        },
        sb,
      );
      await support.mode(path.join(root, 'out/d'), magic0o755);
    },
  ],
  [
    'final semantic hardening',
    'never chmods a symlink target through the directory helper',
    async ({ root, outside }: DeepReadonly<support.Fixture>): Promise<void> => {
      const outsideDir: string = path.join(outside, 'mode-target');
      await fs.mkdir(outsideDir);
      await fs.chmod(outsideDir, magic0o700);
      await support.dirLink(path.join(root, 'dir-link'), outsideDir);
      await expect(chmodDirectoryNoFollow(path.join(root, 'dir-link'), magic0o755)).rejects.toBeInstanceOf(Error);
      await support.mode(outsideDir, magic0o700);
    },
  ],
]);
