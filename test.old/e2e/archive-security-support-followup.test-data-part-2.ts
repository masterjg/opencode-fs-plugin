import {
  ARCHIVE_STEP_2,
  ARCHIVE_STEP_7,
  ARCHIVE_STEP_8,
} from './archive-steps.js';
import { archiveExtractStep } from './archive-fixture-builders.js';
import { withProperty } from '../values.js';

export const PART_2: unknown[] = [
  {
    group: 'follow-up hardening',
    name: 'falls back to safe tar member names for traversing and external sources',
    steps: [
      ['mkdir', 'base'],
      ['mkdir', 'outside'],
      [
        'write',
        'outside/file',
        'x',
      ],
      [
        'tarMembers',
        'escape.tar',
        [['../outside/file'], ['base', ['file']]],
      ],
      [
        'tarMembers',
        'external.tar',
        [[withProperty('$outsideFile', true)], [null, ['target.txt']]],
      ],
      [
        'tarSelf',
        'self.tar',
        [[withProperty('$root', '')], '.'],
      ],
    ],
  },
  {
    group: 'follow-up hardening',
    name: 'keeps tar exclusion and bounded traversal order',
    steps: [
      ['mkdir', 'dir/skip'],
      [
        'write',
        'dir/a.txt',
        'a',
      ],
      [
        'write',
        'dir/skip/b.txt',
        'b',
      ],
      [
        'write',
        'dir/z.txt',
        'z',
      ],
      [
        'run',
        'tar',
        {
          archive: 'tree.tar',
          exclude: ['skip'],
          mode: 'create',
          paths: ['dir'],
        },
      ],
      [
        'run',
        'tar',
        { archive: 'tree.tar', mode: 'list' },
      ],
      ['expectStdout', 'dir/a.txt'],
      ['expectStdout', 'dir/z.txt'],
      ['expectStdoutMissing', 'skip'],
    ],
  },
  {
    group: 'follow-up hardening',
    name: 'refuses a directory member final symlink even when external is allowed',
    steps: [
      ARCHIVE_STEP_2,
      ARCHIVE_STEP_7,
      archiveExtractStep(
        'refuse',
        'cpio',
        'dir.cpio',
        'archive',
      ),
      ['expectNoRequest', 'out/dir'],
      ARCHIVE_STEP_8,
      ['expectLink', 'out/dir'],
    ],
  },
];
