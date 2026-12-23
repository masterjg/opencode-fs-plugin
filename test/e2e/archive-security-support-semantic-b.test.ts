import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import {
  chmodDirectoryNoFollow,
  safeDirectoryMode,
  safeMode,
} from '../../src/core/safe-output.js';
import {
  magic0,
  magic0o022,
  magic0o100000,
  magic0o100644,
  magic0o100666,
  magic0o100777,
  magic0o1755,
  magic0o1777,
  magic0o600,
  magic0o644,
  magic0o666,
  magic0o755,
  magic0o777,
} from '../magic-numbers.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { tarTool } from '../../src/tools/tar.js';

support.defineArchiveTests([
  [
    'final semantic hardening',
    'applies umask to archive file modes and preserves explicit 0000',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      expect(safeMode(magic0o666, magic0o022)).toBe(magic0o644);
      expect(safeMode(magic0o777, magic0o022)).toBe(magic0o755);
      expect(safeMode(magic0, magic0o022)).toBe(magic0);
      expect(safeDirectoryMode(magic0o1777, magic0o022)).toBe(magic0o1755);
      const cpioMembers: readonly support.Member[] = [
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
      await support.writeArchive(
        root,
        'umask.cpio',
        support.encodeCpio(cpioMembers),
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
      await support.modes(root, 'cpio-out', [
        ['file666', magic0o644],
        ['file777', magic0o755],
        ['file000', magic0],
      ]);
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
      await support.modes(root, 'tar-out', [
        ['file0', magic0o644],
        ['file1', magic0o755],
        ['file2', magic0],
      ]);
    },
  ],
  [
    'final semantic hardening',
    'applies archive modes through the open handle and keeps contents',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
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
    },
  ],
  [
    'final semantic hardening',
    'reports directory handle chmod errors',
    async ({ root }: DeepReadonly<support.Fixture>): Promise<void> => {
      await expect(chmodDirectoryNoFollow(path.join(root, 'missing'), magic0o755)).rejects.toMatchObject({
        code: 'not-found',
      });
    },
  ],
  [
    'final semantic hardening',
    'skips duplicate ZIP members with noOverwrite',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      const members: readonly support.Member[] = [
        {
          data: Buffer.from('first'),
          mode: magic0o100644,
          name: 'dup.txt',
        },
        {
          data: Buffer.from('second'),
          mode: magic0o100644,
          name: 'dup.txt',
        },
      ];
      await support.writeArchive(
        root,
        'duplicate.zip',
        await support.encodeZip(members),
      );
      const run = await support.run(
        unzipTool,
        {
          archive: 'duplicate.zip',
          directory: 'out',
          noOverwrite: true,
        },
        sb,
      );
      await support.file(path.join(root, 'out/dup.txt'), 'first');
      expect(run.result?.metadata.members).toEqual(['dup.txt']);
    },
  ],
]);
