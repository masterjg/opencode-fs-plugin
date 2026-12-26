import {
  ARCHIVE_STEP_14,
  ARCHIVE_STEP_15,
  ARCHIVE_STEP_34,
  ARCHIVE_STEP_36,
  ARCHIVE_STEP_37,
  ARCHIVE_STEP_38,
  ARCHIVE_STEP_39,
  ARCHIVE_STEP_40,
  ARCHIVE_STEP_41,
  ARCHIVE_STEP_42,
  ARCHIVE_STEP_43,
  ARCHIVE_STEP_44,
  ARCHIVE_STEP_45,
  ARCHIVE_STEP_46,
} from './archive-steps.js';
import {
  archiveExtractStep,
  SYMLINK_ESCAPE_MEMBERS,
  zipExtractStep,
} from './archive-fixture-builders.js';

export const PART_1: unknown[] = [
  {
    group: 'final semantic hardening',
    name: 'rejects tar members beneath an archive-created symlink',
    steps: [
      [
        'encoded',
        'tar',
        [
          'symlink.tar',
          SYMLINK_ESCAPE_MEMBERS,
        ],
      ],
      ARCHIVE_STEP_34,
      archiveExtractStep(
        'refuse',
        'tar',
        'symlink.tar',
        'archive',
      ),
      ARCHIVE_STEP_14,
      ARCHIVE_STEP_15,
      ARCHIVE_STEP_36,
    ],
  },
  {
    group: 'final semantic hardening',
    name: 'rejects zip members beneath an archive-created symlink',
    steps: [
      [
        'encoded',
        'zip',
        [
          'symlink.zip',
          SYMLINK_ESCAPE_MEMBERS,
        ],
      ],
      ARCHIVE_STEP_34,
      zipExtractStep(
        'refuse',
        'symlink.zip',
        'archive',
      ),
      ARCHIVE_STEP_14,
      ARCHIVE_STEP_15,
      ARCHIVE_STEP_36,
    ],
  },
  {
    group: 'final semantic hardening',
    name: 'rejects cpio members beneath an archive-created symlink',
    steps: [
      [
        'encoded',
        'cpio',
        [
          'symlink.cpio',
          SYMLINK_ESCAPE_MEMBERS,
        ],
      ],
      ARCHIVE_STEP_34,
      archiveExtractStep(
        'refuse',
        'cpio',
        'symlink.cpio',
        'archive',
      ),
      ARCHIVE_STEP_14,
      ARCHIVE_STEP_15,
      ARCHIVE_STEP_36,
    ],
  },
  {
    group: 'final semantic hardening',
    name: 'applies private and sticky directory modes on tar extraction',
    steps: [
      ARCHIVE_STEP_37,
      ARCHIVE_STEP_38,
      ARCHIVE_STEP_39,
      ARCHIVE_STEP_40,
      ARCHIVE_STEP_41,
      ARCHIVE_STEP_42,
      [
        'run',
        'tar',
        {
          archive: 'modes.tar',
          mode: 'create',
          paths: ['src'],
        },
      ],
      [
        'run',
        'tar',
        {
          archive: 'modes.tar',
          directory: 'out',
          mode: 'extract',
        },
      ],
      ARCHIVE_STEP_43,
      ARCHIVE_STEP_44,
      ARCHIVE_STEP_45,
      ARCHIVE_STEP_46,
    ],
  },
];
