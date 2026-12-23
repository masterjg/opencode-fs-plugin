import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import {
  chmodDirectoryNoFollow,
  safeDirectoryMode,
  safeMode,
} from '../../src/core/safe-output.js';
import {
  cpioUmaskTest,
  tarHandleModeTest,
  tarUmaskTest,
  zipHandleModeTest,
} from './archive-security-support-semantic-b-actions.js';
import {
  magic0,
  magic0o022,
  magic0o100644,
  magic0o1755,
  magic0o1777,
  magic0o644,
  magic0o666,
  magic0o755,
  magic0o777,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { unzipTool } from '../../src/tools/zip.js';

support.defineArchiveTests([
  [
    'final semantic hardening',
    'applies umask to archive file modes and preserves explicit 0000',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
      expect(safeMode(magic0o666, magic0o022)).toBe(magic0o644);
      expect(safeMode(magic0o777, magic0o022)).toBe(magic0o755);
      expect(safeMode(magic0, magic0o022)).toBe(magic0);
      expect(safeDirectoryMode(magic0o1777, magic0o022)).toBe(magic0o1755);
      await cpioUmaskTest(fixture);
      await tarUmaskTest(fixture);
    },
  ],
  [
    'final semantic hardening',
    'applies archive modes through the open handle and keeps contents',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
      await tarHandleModeTest(fixture);
      await zipHandleModeTest(fixture);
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
