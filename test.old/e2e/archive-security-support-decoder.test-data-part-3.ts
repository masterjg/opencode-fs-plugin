import { ARCHIVE_STEP_2, ARCHIVE_STEP_3 } from './archive-steps.js';
import {
  ELEVEN,
  ONE,
  SIX,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { NUMBER_30000, NUMBER_677 } from '../numbers.js';
import { archiveExtractStep } from './archive-fixture-builders.js';
import { withProperty } from '../values.js';

export const PART_3: unknown[] = [
  {
    group: 'archive decoder hardening',
    name: 'reads static legacy-octal old-padding newc archives, including an empty archive',
    steps: [
      [
        'writeBytes',
        'legacy.cpio',
        withProperty('$fixture', 'legacy'),
      ],
      [
        'run',
        'cpio',
        { archive: 'legacy.cpio', mode: 'list' },
      ],
      ['expectStdoutEqual', 'legacy.txt\n'],
      [
        'run',
        'cpio',
        {
          archive: 'legacy.cpio',
          directory: 'out',
          mode: 'extract',
        },
      ],
      [
        'expectFile',
        'out/legacy.txt',
        'old\n',
      ],
      [
        'writeBytes',
        'empty-legacy.cpio',
        withProperty('$fixture', 'legacyEmpty'),
      ],
      [
        'run',
        'cpio',
        { archive: 'empty-legacy.cpio', mode: 'list' },
      ],
      ['expectStdoutEqual', '\n'],
      ['expectMembersCount', ZERO],
    ],
  },
  {
    group: 'archive decoder hardening',
    name: 'maps a directory member creation failure to an archive error',
    steps: [
      ARCHIVE_STEP_2,
      ARCHIVE_STEP_3,
      [
        'write',
        'out/dir',
        'blocker',
      ],
      archiveExtractStep(
        'refuse',
        'cpio',
        'dir.cpio',
        'exists',
      ),
    ],
  },
  {
    group: 'archive decoder hardening',
    name: 'round-trips a member larger than 16 MiB through hexadecimal newc fields',
    steps: [['bigCreate'], ['bigRoundTrip']],
    timeout: NUMBER_30000,
  },
  {
    group: 'archive decoder hardening',
    name: 'rejects alphabetic and numeric suffix overflow before writing any chunk',
    steps: [
      [
        'repeat',
        'data',
        ['x', NUMBER_677],
      ],
      [
        'refuse',
        'split',
        [
          {
            bytes: ONE,
            input: 'data',
            prefix: 's',
            suffixLength: TWO,
          },
          'invalid',
        ],
      ],
      [
        'expectLeftovers',
        's',
        [],
      ],
      [
        'repeat',
        'small',
        ['x', ELEVEN],
      ],
      [
        'refuse',
        'split',
        [
          {
            bytes: ONE,
            input: 'small',
            numeric: true,
            prefix: 'n',
            suffixLength: ONE,
          },
          'invalid',
        ],
      ],
      [
        'expectLeftovers',
        'n',
        [],
      ],
      [
        'run',
        'split',
        {
          bytes: TWO,
          input: 'small',
          numeric: true,
          prefix: 'm',
          suffixLength: ONE,
        },
      ],
      ['expectChunks', SIX],
      [
        'expectLeftovers',
        'm',
        [
          'm0',
          'm1',
          'm2',
          'm3',
          'm4',
          'm5',
        ],
      ],
    ],
    timeout: NUMBER_30000,
  },
];
