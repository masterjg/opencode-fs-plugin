import {
  ARCHIVE_STEP_29,
  ARCHIVE_STEP_30,
  ARCHIVE_STEP_31,
  ARCHIVE_STEP_32,
  ARCHIVE_STEP_33,
} from './archive-steps.js';

export const PART_4: unknown[] = [
  {
    group: 'final review hardening',
    name: 'strips setuid/setgid on ar extraction',
    steps: [
      ARCHIVE_STEP_29,
      ARCHIVE_STEP_30,
      ARCHIVE_STEP_31,
      [
        'run',
        'ar',
        {
          archive: 'mode.a',
          mode: 'create',
          paths: ['setuid'],
        },
      ],
      [
        'run',
        'ar',
        {
          archive: 'mode.a',
          directory: 'out',
          mode: 'extract',
        },
      ],
      ARCHIVE_STEP_32,
      ARCHIVE_STEP_33,
    ],
  },
];
