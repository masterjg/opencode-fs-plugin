import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import {
  magic0o1755,
  magic0o1777,
  magic0o700,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';

support.defineArchiveTests([
  ...support.DIRECTORY_LABELS.map((label: support.FormatLabel): support.Test => [
    'final semantic hardening',
    `rejects ${label} members beneath an archive-created symlink`,
    async ({
      root,
      outside,
      sb,
    }: DeepReadonly<support.Fixture>): Promise<void> => {
      const archive: string = support.archiveOf(label, 'symlink');
      await support.writeArchive(
        root,
        archive,
        await support.encode(label, support.symlinkMembers('')),
      );
      await support.trap(
        root,
        outside,
        'sub',
      );
      await support.run(
        support.FORMATS[label].extractSpec,
        support.extractOf(label, archive),
        sb,
        'archive',
      );
      const planted: string = path.join(outside, 'pwn');
      await support.missing(path.join(root, 'out/link'));
      await support.missing(planted);
      await support.file(path.join(outside, 'target.txt'), 'outside-original');
    },
  ]),
  ...support.DIRECTORY_MODE_CASES.map((testCase: DeepReadonly<support.ArchiveCase>): support.Test => [
    'final semantic hardening',
    `applies private and sticky directory modes on ${testCase.label} extraction`,
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      await fs.mkdir(path.join(root, 'src/private'), { recursive: true });
      await fs.mkdir(path.join(root, 'src/sticky'), { recursive: true });
      await fs.writeFile(path.join(root, 'src/private/only-owner'), 'x');
      await fs.writeFile(path.join(root, 'src/sticky/shared'), 'x');
      await fs.chmod(path.join(root, 'src/private'), magic0o700);
      await fs.chmod(path.join(root, 'src/sticky'), magic0o1777);
      await support.createThenExtract(testCase, sb);
      await support.mode(path.join(root, 'out/src/private'), magic0o700);
      await support.mode(path.join(root, 'out/src/sticky'), magic0o1755);
      await eachSequential(['private/only-owner', 'sticky/shared'], async (name): Promise<void> => {
        await support.file(path.join(
          root,
          'out/src',
          name,
        ), 'x');
      });
    },
  ]),
]);
