import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  defineToolCases,
  type ToolCase,
  toolCase,
} from '../cases.js';
import {
  errorCase,
  fails,
  seed,
  setup,
  stdoutOf,
  tarBytes,
} from './edge-support.js';
import {
  namedKey104,
  namedKey106,
  namedKey111,
  namedKey98,
} from '../named-keys.js';
import {
  pathExists,
  runSpec,
} from '../helpers.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { expect } from 'vitest';
import { magic1 } from '../magic-numbers.js';
import { tarTool } from '../../src/tools/tar.js';

/** Archive table. */
const ARCHIVE_CASES: ToolCase[] = [
  toolCase(
    'covers tar verbose, exclude, strip and symlinks',
    tarTool,
    { archive: 'a.tar', mode: 'list' },
    {
      before: async ({ root, sb }): Promise<void> => {
        await seed(root, {
          [namedKey104]: { symlink: 'sub/a' },
          [namedKey106]: 'a',
          [namedKey111]: 'x',
        });
        expect(
          stdoutOf(
            await runSpec(
              tarTool,
              {
                archive: 'a.tar',
                exclude: ['*.log'],
                mode: 'create',
                paths: ['dir'],
                verbose: true,
              },
              sb,
            ),
          ),
        ).toContain('dir/sub/a');
      },
      check: async (result, { root, sb }): Promise<void> => {
        expect(stdoutOf(result)).not.toContain('skip.log');
        await fs.mkdir(path.join(root, 'out'));
        await runSpec(
          tarTool,
          {
            archive: 'a.tar',
            directory: 'out',
            mode: 'extract',
            stripComponents: magic1,
          },
          sb,
        );
        expect(await pathExists(path.join(root, 'out/sub/a'))).toBe(true);
        expect((await fs.lstat(path.join(root, 'out/link'))).isSymbolicLink()).toBe(true);
      },
    },
  ),
  errorCase({
    before: async ({ root, sb }): Promise<void> => {
      await Promise.all([
        fs.writeFile(path.join(root, 'evil.tar'), await tarBytes([[{ name: '../evil' }, 'x']])),
        fs.writeFile(
          path.join(root, 'link.tar'),
          await tarBytes([
            [
              {
                linkname: '/etc/passwd',
                name: 'link',
                type: 'symlink',
              },
            ],
          ]),
        ),
      ]);
      await fails(
        tarTool,
        { archive: 'evil.tar', mode: 'extract' },
        sb,
        'archive',
      );
    },
    error: 'archive',
    input: { archive: 'link.tar', mode: 'extract' },
    name: 'rejects tar path traversal and symlink escapes',
    spec: tarTool,
  }),
  toolCase(
    'covers zip symlinks and lazy list extraction',
    unzipTool,
    { archive: 'a.zip', mode: 'list' },
    {
      before: async ({ root, sb }): Promise<void> => {
        await seed(root, { [namedKey98]: 'a', [namedKey104]: { symlink: 'a' } });
        await runSpec(
          zipTool,
          { archive: 'a.zip', paths: ['dir'] },
          sb,
        );
      },
      check: async (result, { root, sb }): Promise<void> => {
        expect(result).toBeDefined();
        await fs.mkdir(path.join(root, 'out'));
        await runSpec(
          unzipTool,
          { archive: 'a.zip', directory: 'out' },
          sb,
        );
        expect((await fs.lstat(path.join(root, 'out/dir/link'))).isSymbolicLink()).toBe(true);
        await fs.writeFile(path.join(root, 'bad.zip'), 'not zip');
        await expect(runSpec(
          unzipTool,
          { archive: 'bad.zip', mode: 'list' },
          sb,
        )).rejects.toBeTruthy();
      },
      stdoutContains: 'dir/link',
    },
  ),
];

defineToolCases(
  'archive edge cases',
  setup,
  [...ARCHIVE_CASES],
);
