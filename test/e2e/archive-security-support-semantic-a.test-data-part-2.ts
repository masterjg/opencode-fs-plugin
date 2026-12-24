import {
  NUMBER_16576,
  NUMBER_16877,
  NUMBER_201,
} from '../numbers.js';
import { OCTAL_700, OCTAL_755 } from '../../src/core/numbers-base.js';
import { ARCHIVE_STEP_35 } from './archive-steps.js';
import { withProperty } from '../values.js';

export const PART_2: unknown[] = [
  {
    group: 'final semantic hardening',
    name: 'applies only the last duplicate directory mode',
    steps: [
      [
        'cpio',
        'duplicate-dir.cpio',
        [
          {
            directory: true,
            mode: NUMBER_16576,
            name: 'd',
          },
          {
            directory: true,
            mode: NUMBER_16877,
            name: 'd',
          },
        ],
      ],
      [
        'run',
        'cpio',
        {
          archive: 'duplicate-dir.cpio',
          directory: 'out',
          mode: 'extract',
        },
      ],
      ARCHIVE_STEP_35,
      [
        'cpio',
        'alias-dir.cpio',
        [
          {
            directory: true,
            mode: NUMBER_16576,
            name: 'd',
          },
          {
            directory: true,
            mode: NUMBER_16877,
            name: './d',
          },
        ],
      ],
      [
        'run',
        'cpio',
        {
          archive: 'alias-dir.cpio',
          directory: 'alias-out',
          mode: 'extract',
        },
      ],
      [
        'expectMode',
        'alias-out/d',
        OCTAL_755,
      ],
    ],
  },
  {
    group: 'final semantic hardening',
    name: 'updates an existing unreadable directory mode',
    steps: [
      [
        'cpio',
        'unreadable.cpio',
        [
          {
            directory: true,
            mode: NUMBER_16877,
            name: 'd',
          },
        ],
      ],
      ['mkdir', 'out/d'],
      [
        'chmod',
        'out/d',
        NUMBER_201,
      ],
      [
        'run',
        'cpio',
        {
          archive: 'unreadable.cpio',
          directory: 'out',
          mode: 'extract',
        },
      ],
      ARCHIVE_STEP_35,
    ],
  },
  {
    group: 'final semantic hardening',
    name: 'never chmods a symlink target through the directory helper',
    steps: [
      ['mkdir', withProperty('$outside', 'mode-target')],
      [
        'chmod',
        withProperty('$outside', 'mode-target'),
        OCTAL_700,
      ],
      [
        'dirLink',
        'dir-link',
        withProperty('$outside', 'mode-target'),
      ],
      [
        'expectChmodReject',
        'dir-link',
        OCTAL_755,
      ],
      [
        'expectMode',
        withProperty('$outside', 'mode-target'),
        OCTAL_700,
      ],
    ],
  },
];
