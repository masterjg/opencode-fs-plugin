import {
  NUMBER_1005,
  NUMBER_1023,
  NUMBER_32768,
  NUMBER_33206,
  NUMBER_33279,
} from '../numbers.js';
import {
  OCTAL_022,
  OCTAL_644,
  OCTAL_666,
  OCTAL_755,
  OCTAL_777,
} from '../../src/core/numbers-base.js';
import { ZERO } from '../../src/core/numbers.js';

export const PART_1: unknown[] = [
  {
    group: 'final semantic hardening',
    name: 'applies umask to archive file modes and preserves explicit 0000',
    steps: [
      [
        'expectSafeModes',
        [
          [
            'file',
            OCTAL_666,
            OCTAL_022,
            OCTAL_644,
          ],
          [
            'file',
            OCTAL_777,
            OCTAL_022,
            OCTAL_755,
          ],
          [
            'file',
            ZERO,
            OCTAL_022,
            ZERO,
          ],
          [
            'dir',
            NUMBER_1023,
            OCTAL_022,
            NUMBER_1005,
          ],
        ],
      ],
      [
        'cpio',
        'umask.cpio',
        [
          {
            data: 'x',
            mode: NUMBER_33206,
            name: 'file666',
          },
          {
            data: 'x',
            mode: NUMBER_33279,
            name: 'file777',
          },
          {
            data: 'x',
            mode: NUMBER_32768,
            name: 'file000',
          },
        ],
      ],
      [
        'run',
        'cpio',
        {
          archive: 'umask.cpio',
          directory: 'cpio-out',
          mode: 'extract',
        },
      ],
      [
        'expectMode',
        'cpio-out/file666',
        OCTAL_644,
      ],
      [
        'expectMode',
        'cpio-out/file777',
        OCTAL_755,
      ],
      [
        'expectMode',
        'cpio-out/file000',
        ZERO,
      ],
      [
        'tarModes',
        'umask.tar',
        [
          OCTAL_666,
          OCTAL_777,
          ZERO,
        ],
      ],
      [
        'run',
        'tar',
        {
          archive: 'umask.tar',
          directory: 'tar-out',
          mode: 'extract',
        },
      ],
      [
        'expectMode',
        'tar-out/file0',
        OCTAL_644,
      ],
      [
        'expectMode',
        'tar-out/file1',
        OCTAL_755,
      ],
      [
        'expectMode',
        'tar-out/file2',
        ZERO,
      ],
    ],
  },
];
