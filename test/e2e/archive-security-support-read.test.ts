import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import {
  childSymlinkTest,
  cpioTargetsTest,
  tarListTest,
  unzipListTest,
} from './archive-security-support-read-actions.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffSymlinkTest } from './archive-security-support-read-diff-actions.js';
import { expect } from 'vitest';
import { grepTool } from '../../src/tools/grep.js';

support.defineArchiveTests([
  [
    'archive read permission',
    'gates tar list and extract on the resolved archive target',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await tarListTest(fixture),
  ],
  [
    'archive read permission',
    'gates unzip list on the resolved archive target',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await unzipListTest(fixture),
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
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await childSymlinkTest(fixture),
  ],
  [
    'archive extraction escapes',
    'rejects absolute and traversing cpio symlink targets before writing beneath them',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await cpioTargetsTest(fixture),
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
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await diffSymlinkTest(fixture),
  ],
]);
