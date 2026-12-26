import {
  OCTAL_100644,
  OCTAL_600,
  OCTAL_644,
  OCTAL_666,
  OCTAL_755,
} from '../../src/core/numbers-base.js';
import { ARCHIVE_STEP_3 } from './archive-steps.js';
import { withProperty } from '../values.js';

export const PART_2: unknown[] = [
  {
    group: 'final semantic hardening',
    name: 'applies archive modes through the open handle and keeps contents',
    steps: [
      [
        'write',
        'file',
        'new',
      ],
      [
        'chmod',
        'file',
        OCTAL_666,
      ],
      [
        'run',
        'tar',
        {
          archive: 'handle.tar',
          mode: 'create',
          paths: ['file'],
        },
      ],
      ARCHIVE_STEP_3,
      [
        'write',
        'out/file',
        'old',
      ],
      [
        'chmod',
        'out/file',
        OCTAL_600,
      ],
      [
        'run',
        'tar',
        {
          archive: 'handle.tar',
          directory: 'out',
          mode: 'extract',
        },
      ],
      [
        'expectFile',
        'out/file',
        'new',
      ],
      [
        'expectMode',
        'out/file',
        OCTAL_644,
      ],
      [
        'write',
        'zfile',
        'zip-new',
      ],
      [
        'chmod',
        'zfile',
        OCTAL_666,
      ],
      [
        'run',
        'zip',
        { archive: 'handle.zip', paths: ['zfile'] },
      ],
      [
        'write',
        'out/zfile',
        'zip-old',
      ],
      [
        'chmod',
        'out/zfile',
        OCTAL_600,
      ],
      [
        'run',
        'unzip',
        {
          archive: 'handle.zip',
          directory: 'out',
          overwrite: true,
        },
      ],
      [
        'expectFile',
        'out/zfile',
        'zip-new',
      ],
      [
        'expectMode',
        'out/zfile',
        OCTAL_644,
      ],
    ],
  },
  {
    group: 'final semantic hardening',
    name: 'reports directory handle chmod errors',
    steps: [
      [
        'expectChmodCode',
        withProperty('$root', 'missing'),
        [OCTAL_755, 'not-found'],
      ],
    ],
  },
  {
    group: 'final semantic hardening',
    name: 'skips duplicate ZIP members with noOverwrite',
    steps: [
      [
        'encoded',
        'zip',
        [
          'duplicate.zip',
          [
            {
              data: 'first',
              mode: OCTAL_100644,
              name: 'dup.txt',
            },
            {
              data: 'second',
              mode: OCTAL_100644,
              name: 'dup.txt',
            },
          ],
        ],
      ],
      [
        'run',
        'unzip',
        {
          archive: 'duplicate.zip',
          directory: 'out',
          noOverwrite: true,
        },
      ],
      [
        'expectFile',
        'out/dup.txt',
        'first',
      ],
      ['expectMembers', ['dup.txt']],
    ],
  },
];
