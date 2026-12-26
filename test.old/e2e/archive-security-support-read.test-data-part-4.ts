import {
  ARCHIVE_STEP_16,
  ARCHIVE_STEP_17,
  ARCHIVE_STEP_18,
  ARCHIVE_STEP_8,
} from './archive-steps.js';
import { withProperty } from '../values.js';
import { ZERO } from '../../src/core/numbers.js';

export const PART_4: unknown[] = [
  {
    group: 'symlink read permission',
    name: 'gates grep on the resolved external file before reading',
    steps: [
      ARCHIVE_STEP_16,
      [
        'untouched',
        'grep',
        { paths: ['secret'], pattern: 'outside' },
      ],
      [
        'run',
        'grep',
        { paths: ['secret'], pattern: 'outside' },
      ],
      ['expectStdout', 'outside-original'],
      [
        'expectRequested',
        'fs_grep',
        withProperty('$outsideFile', true),
      ],
    ],
  },
  {
    group: 'symlink read permission',
    name: 'gates diff on resolved file symlinks and recursive symlink children',
    steps: [
      [
        'write',
        'local',
        'local\n',
      ],
      ARCHIVE_STEP_16,
      [
        'deny',
        'diff',
        [{ left: 'secret', right: 'local' }, 'external'],
      ],
      ARCHIVE_STEP_17,
      ARCHIVE_STEP_18,
      [
        'symlink',
        'left/secret',
        withProperty('$outsideFile', true),
      ],
      [
        'write',
        'right/secret',
        'different\n',
      ],
      [
        'deny',
        'diff',
        [
          {
            left: 'left',
            recursive: true,
            right: 'right',
          },
          'external',
        ],
      ],
      ARCHIVE_STEP_8,
      [
        'write',
        'target',
        'same\n',
      ],
      ['remove', 'left/secret'],
      [
        'symlink',
        'left/secret',
        withProperty('$root', 'target'),
      ],
      [
        'write',
        'right/secret',
        'same\n',
      ],
      [
        'run',
        'diff',
        {
          left: 'left',
          recursive: true,
          right: 'right',
        },
      ],
      ['expectExit', ZERO],
    ],
  },
];
