import {
  ARCHIVE_STEP_14,
  ARCHIVE_STEP_15,
  ARCHIVE_STEP_34,
} from './archive-steps.js';
import {
  OCTAL_100644,
  OCTAL_120777,
  OCTAL_644,
  OCTAL_755,
} from '../../src/core/numbers-base.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { archiveExtractStep } from './archive-fixture-builders.js';

export const PART_1: unknown[] = [
  {
    group: 'final semantic hardening',
    name: 'rejects a tar symlink ancestor after strip-components canonicalization',
    steps: [
      [
        'encoded',
        'tar',
        [
          'strip.tar',
          [
            {
              mode: OCTAL_120777,
              name: 'prefix/link',
              target: 'sub',
            },
            {
              data: 'pwned',
              mode: OCTAL_100644,
              name: 'prefix/link/file',
            },
          ],
        ],
      ],
      ARCHIVE_STEP_34,
      [
        'refuse',
        'tar',
        [
          {
            archive: 'strip.tar',
            directory: 'out',
            mode: 'extract',
            stripComponents: ONE,
          },
          'archive',
        ],
      ],
      ARCHIVE_STEP_14,
      ARCHIVE_STEP_15,
    ],
  },
  {
    group: 'final semantic hardening',
    name: 'rejects canonical and duplicate archive symlink collisions',
    steps: [
      [
        'cpio',
        'canonical.cpio',
        [
          {
            mode: OCTAL_120777,
            name: 'a/./link',
            target: 'sub',
          },
          {
            data: 'pwned',
            mode: OCTAL_100644,
            name: 'a/link/file',
          },
        ],
      ],
      [
        'cpio',
        'duplicate.cpio',
        [
          {
            mode: OCTAL_120777,
            name: 'link',
            target: 'sub',
          },
          {
            data: 'pwned',
            mode: OCTAL_100644,
            name: 'link',
          },
        ],
      ],
      ARCHIVE_STEP_34,
      archiveExtractStep(
        'refuse',
        'cpio',
        'canonical.cpio',
        'archive',
      ),
      ARCHIVE_STEP_14,
      archiveExtractStep(
        'refuse',
        'cpio',
        'duplicate.cpio',
        'archive',
      ),
      ARCHIVE_STEP_14,
      ARCHIVE_STEP_15,
    ],
  },
  {
    group: 'final semantic hardening',
    name: 'applies safe ZIP defaults when Unix mode bits are absent',
    steps: [
      [
        'encoded',
        'zip',
        [
          'dos.zip',
          [
            {
              data: 'dos',
              mode: ZERO,
              name: 'dos.txt',
            },
            {
              directory: true,
              mode: ZERO,
              name: 'dosdir/',
            },
          ],
        ],
      ],
      [
        'run',
        'unzip',
        { archive: 'dos.zip', directory: 'out' },
      ],
      [
        'expectMode',
        'out/dos.txt',
        OCTAL_644,
      ],
      [
        'expectMode',
        'out/dosdir',
        OCTAL_755,
      ],
      [
        'expectFile',
        'out/dos.txt',
        'dos',
      ],
    ],
  },
];
