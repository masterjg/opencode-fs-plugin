import {
  ARCHIVE_STEP_10,
  ARCHIVE_STEP_11,
  ARCHIVE_STEP_12,
  ARCHIVE_STEP_13,
  ARCHIVE_STEP_14,
  ARCHIVE_STEP_15,
  ARCHIVE_STEP_3,
  ARCHIVE_STEP_8,
  ARCHIVE_STEP_9,
} from './archive-steps.js';
import { OCTAL_100644, OCTAL_120777 } from '../../src/core/numbers-base.js';
import { archiveExtractStep } from './archive-fixture-builders.js';
import { withProperty } from '../values.js';

export const PART_3: unknown[] = [
  {
    group: 'archive extraction escapes',
    name: 'rejects absolute and traversing cpio symlink targets before writing beneath them',
    steps: [
      [
        'cpio',
        'absolute.cpio',
        [
          {
            mode: OCTAL_120777,
            name: 'link',
            target: withProperty('$outside', 'pwn'),
          },
          {
            data: 'pwned',
            mode: OCTAL_100644,
            name: 'link/pwn',
          },
        ],
      ],
      [
        'cpio',
        'traverse.cpio',
        [
          {
            mode: OCTAL_120777,
            name: 'link',
            target: '../../pwn',
          },
          {
            data: 'pwned',
            mode: OCTAL_100644,
            name: 'link/pwn',
          },
        ],
      ],
      [
        'cpio',
        'empty-link.cpio',
        [
          {
            mode: OCTAL_120777,
            name: 'link',
            target: '',
          },
          {
            data: 'pwned',
            mode: OCTAL_100644,
            name: 'link/pwn',
          },
        ],
      ],
      archiveExtractStep(
        'refuse',
        'cpio',
        'empty-link.cpio',
        'archive',
      ),
      ARCHIVE_STEP_14,
      archiveExtractStep(
        'refuse',
        'cpio',
        'absolute.cpio',
        'archive',
      ),
      ARCHIVE_STEP_15,
      archiveExtractStep(
        'refuse',
        'cpio',
        'traverse.cpio',
        'archive',
      ),
      ARCHIVE_STEP_15,
    ],
  },
  {
    group: 'archive extraction escapes',
    name: 'gates an ar extraction root symlink and a child symlink escape',
    steps: [
      [
        'ar',
        'case.a',
        ['dir/file', 'x'],
      ],
      ARCHIVE_STEP_9,
      [
        'deny',
        'ar',
        [
          {
            archive: 'case.a',
            directory: 'out',
            mode: 'extract',
          },
          'basic',
        ],
      ],
      ARCHIVE_STEP_10,
      ARCHIVE_STEP_11,
      ARCHIVE_STEP_3,
      ARCHIVE_STEP_12,
      [
        'deny',
        'ar',
        [
          {
            archive: 'case.a',
            directory: 'out',
            mode: 'extract',
          },
          'external',
        ],
      ],
      ARCHIVE_STEP_8,
      ARCHIVE_STEP_13,
    ],
  },
];
