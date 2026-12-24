import { ARCHIVE_LINK_CREATE } from './archive-fixture-builders.js';
import { ARCHIVE_STEP_1 } from './archive-steps.js';

export const PART_2: unknown[] = [
  {
    group: 'final symlink output writes',
    name: 'gates tar create through an external archive symlink',
    steps: [
      ARCHIVE_STEP_1,
      [
        'untouched',
        'tar',
        ARCHIVE_LINK_CREATE,
      ],
    ],
  },
  {
    group: 'final symlink output writes',
    name: 'gates zip create through an external archive symlink',
    steps: [
      ARCHIVE_STEP_1,
      [
        'untouched',
        'zip',
        {
          archive: 'archive-link',
          input: 'x',
          member: 'member',
        },
      ],
    ],
  },
  {
    group: 'final symlink output writes',
    name: 'gates cpio create through an external archive symlink',
    steps: [
      ARCHIVE_STEP_1,
      [
        'untouched',
        'cpio',
        ARCHIVE_LINK_CREATE,
      ],
    ],
  },
  {
    group: 'final symlink output writes',
    name: 'gates ar create through an external archive symlink',
    steps: [
      [
        'write',
        'member.txt',
        'x',
      ],
      ARCHIVE_STEP_1,
      [
        'untouched',
        'ar',
        {
          archive: 'archive-link',
          mode: 'create',
          paths: ['member.txt'],
        },
      ],
    ],
  },
];
