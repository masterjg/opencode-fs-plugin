import {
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

export const PART_2: unknown[] = [
  {
    group: 'final semantic hardening',
    name: 'applies private and sticky directory modes on zip extraction',
    steps: [
      ARCHIVE_STEP_37,
      ARCHIVE_STEP_38,
      ARCHIVE_STEP_39,
      ARCHIVE_STEP_40,
      ARCHIVE_STEP_41,
      ARCHIVE_STEP_42,
      [
        'run',
        'zip',
        { archive: 'modes.zip', paths: ['src'] },
      ],
      [
        'run',
        'unzip',
        { archive: 'modes.zip', directory: 'out' },
      ],
      ARCHIVE_STEP_43,
      ARCHIVE_STEP_44,
      ARCHIVE_STEP_45,
      ARCHIVE_STEP_46,
    ],
  },
  {
    group: 'final semantic hardening',
    name: 'applies private and sticky directory modes on cpio extraction',
    steps: [
      ARCHIVE_STEP_37,
      ARCHIVE_STEP_38,
      ARCHIVE_STEP_39,
      ARCHIVE_STEP_40,
      ARCHIVE_STEP_41,
      ARCHIVE_STEP_42,
      [
        'run',
        'cpio',
        {
          archive: 'modes.cpio',
          mode: 'create',
          paths: ['src'],
        },
      ],
      [
        'run',
        'cpio',
        {
          archive: 'modes.cpio',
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
