import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffTool } from '../../src/tools/diff.js';
import { expect } from 'vitest';
import { grepTool } from '../../src/tools/grep.js';
import { magic0 } from '../magic-numbers.js';
import { tarTool } from '../../src/tools/tar.js';

support.defineArchiveTests([
  [
    'archive read permission',
    'gates tar list and extract on the resolved archive target',
    async ({
      root,
      outside,
      sb,
    }: DeepReadonly<support.Fixture>): Promise<void> => {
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
    },
  ],
  [
    'archive read permission',
    'gates unzip list on the resolved archive target',
    async ({
      root,
      outside,
      sb,
    }: DeepReadonly<support.Fixture>): Promise<void> => {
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
    },
  ],
  ...support.EXTRACTION_CASES.map((testCase: DeepReadonly<support.ArchiveCase>): support.Test => [
    'archive extraction escapes',
    `gates a ${testCase.label} extraction root symlink and a child symlink escape`,
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
      await support.run(
        testCase.createSpec,
        testCase.create,
        fixture.sb,
      );
      await support.rootAndChild(testCase, fixture);
    },
  ]),
  [
    'archive extraction escapes',
    'rejects a child symlink that leaves the extraction root but stays in the sandbox',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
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
    },
  ],
  [
    'archive extraction escapes',
    'rejects absolute and traversing cpio symlink targets before writing beneath them',
    async ({
      root,
      outside,
      sb,
    }: DeepReadonly<support.Fixture>): Promise<void> => {
      const outsideTarget: string = path.join(outside, 'pwn');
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
      await support.run(
        cpioTool,
        {
          archive: 'empty-link.cpio',
          directory: 'out',
          mode: 'extract',
        },
        sb,
        'archive',
      );
      await support.missing(path.join(root, 'out/link'));
      await support.run(
        cpioTool,
        {
          archive: 'absolute.cpio',
          directory: 'out',
          mode: 'extract',
        },
        sb,
        'archive',
      );
      await support.missing(outsideTarget);
      await support.run(
        cpioTool,
        {
          archive: 'traverse.cpio',
          directory: 'out',
          mode: 'extract',
        },
        sb,
        'archive',
      );
      await support.missing(path.join(outside, 'pwn'));
    },
  ],
  [
    'archive extraction escapes',
    'gates an ar extraction root symlink and a child symlink escape',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
      await support.writeArchive(
        fixture.root,
        'case.a',
        support.arArchive('dir/file', Buffer.from('x')),
      );
      await support.rootAndChild(support.row(
        'ar',
        'case',
        {},
      ), fixture);
    },
  ],
  [
    'symlink read permission',
    'gates grep on the resolved external file before reading',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
      await fs.symlink(fixture.outsideFile, path.join(fixture.root, 'secret'));
      const denied = await support.untouched(
        grepTool,
        { paths: ['secret'], pattern: 'outside' },
        fixture,
      );
      expect(support.requested(denied, 'external_directory')).toContain(`${fixture.outside}/*`);
      const allowed = await support.run(
        grepTool,
        { paths: ['secret'], pattern: 'outside' },
        fixture.sb,
      );
      expect(allowed.result?.stdout.toString()).toContain('outside-original');
      expect(support.requested(allowed, 'fs_grep')).toContain(fixture.outsideFile);
    },
  ],
  [
    'symlink read permission',
    'gates diff on resolved file symlinks and recursive symlink children',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
      const {
        root,
        outside,
        outsideFile,
        sb,
      }: support.Fixture = fixture;
      await fs.writeFile(path.join(root, 'local'), 'local\n');
      await fs.symlink(outsideFile, path.join(root, 'secret'));
      support.external(await support.deniedRun(
        diffTool,
        { left: 'secret', right: 'local' },
        sb,
      ), outside);
      await fs.mkdir(path.join(root, 'left'));
      await fs.mkdir(path.join(root, 'right'));
      await fs.symlink(outsideFile, path.join(root, 'left/secret'));
      await fs.writeFile(path.join(root, 'right/secret'), 'different\n');
      support.external(
        await support.deniedRun(
          diffTool,
          {
            left: 'left',
            recursive: true,
            right: 'right',
          },
          sb,
        ),
        outside,
      );
      await support.file(outsideFile, 'outside-original');
      await fs.writeFile(path.join(root, 'target'), 'same\n');
      await fs.rm(path.join(root, 'left/secret'));
      await fs.symlink(path.join(root, 'target'), path.join(root, 'left/secret'));
      await fs.writeFile(path.join(root, 'right/secret'), 'same\n');
      const allowed = await support.run(
        diffTool,
        {
          left: 'left',
          recursive: true,
          right: 'right',
        },
        sb,
      );
      expect(allowed.result?.exitCode).toBe(magic0);
    },
  ],
]);
