import {
  ARCHIVE_STEP_10,
  ARCHIVE_STEP_11,
  ARCHIVE_STEP_12,
  ARCHIVE_STEP_13,
  ARCHIVE_STEP_3,
  ARCHIVE_STEP_8,
  ARCHIVE_STEP_9,
} from './archive-steps.js';
import { archiveExtractStep } from './archive-fixture-builders.js';
import { withProperty } from '../values.js';

export const PART_2: unknown[] = [
  {
    group: 'archive extraction escapes',
    name: 'gates a cpio extraction root symlink and a child symlink escape',
    steps: [
      [
        'run',
        'cpio',
        {
          archive: 'case.cpio',
          input: 'x',
          member: 'dir/file',
          mode: 'create',
        },
      ],
      ARCHIVE_STEP_9,
      archiveExtractStep(
        'deny',
        'cpio',
        'case.cpio',
        'basic',
      ),
      ARCHIVE_STEP_10,
      ARCHIVE_STEP_11,
      ARCHIVE_STEP_3,
      ARCHIVE_STEP_12,
      archiveExtractStep(
        'deny',
        'cpio',
        'case.cpio',
        'external',
      ),
      ARCHIVE_STEP_8,
      ARCHIVE_STEP_13,
    ],
  },
  {
    group: 'archive extraction escapes',
    name: 'rejects a child symlink that leaves the extraction root but stays in the sandbox',
    steps: [
      [
        'run',
        'cpio',
        {
          archive: 'inside.cpio',
          input: 'x',
          member: 'dir/file',
          mode: 'create',
        },
      ],
      ['mkdir', 'inside-target'],
      [
        'trap',
        'dir',
        withProperty('$root', 'inside-target'),
      ],
      archiveExtractStep(
        'refuse',
        'cpio',
        'inside.cpio',
        'archive',
      ),
      ['expectMissing', 'inside-target/file'],
    ],
  },
];
