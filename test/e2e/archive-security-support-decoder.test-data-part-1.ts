import { NUMBER_2000 } from '../../src/core/numbers.js';
import { withProperty } from '../values.js';

export const PART_1: unknown[] = [
  {
    group: 'archive decoder hardening',
    name: 'rejects an ar member size that would not advance the offset',
    steps: [
      [
        'writeBytes',
        'negative.a',
        withProperty('$ar', ['a', '-60']),
      ],
      [
        'refuse',
        'ar',
        [{ archive: 'negative.a', mode: 'list' }, 'archive'],
      ],
      [
        'writeBytes',
        'blank-size.a',
        withProperty('$ar', ['a', '']),
      ],
      [
        'refuse',
        'ar',
        [{ archive: 'blank-size.a', mode: 'list' }, 'archive'],
      ],
      [
        'writeBytes',
        'bad-mode.a',
        withProperty(
          '$ar',
          [
            'a',
            '0',
            '99999999',
          ],
        ),
      ],
      [
        'refuse',
        'ar',
        [{ archive: 'bad-mode.a', mode: 'list' }, 'archive'],
      ],
    ],
    timeout: NUMBER_2000,
  },
];
