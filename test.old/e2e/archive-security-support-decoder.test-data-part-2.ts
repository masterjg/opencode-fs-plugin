import {
  FOURTEEN,
  NUMBER_110,
  NUMBER_48,
  ZERO,
} from '../../src/core/numbers.js';
import { NUMBER_54, NUMBER_94 } from '../numbers.js';
import { withProperty } from '../values.js';

export const PART_2: unknown[] = [
  {
    group: 'archive decoder hardening',
    name: 'reads a GNU-compatible hexadecimal newc fixture and rejects invalid fields',
    steps: [
      [
        'writeBytes',
        'gnu.cpio',
        withProperty('$fixture', 'gnu'),
      ],
      [
        'run',
        'cpio',
        { archive: 'gnu.cpio', mode: 'list' },
      ],
      ['expectStdoutEqual', 'hello.txt\n'],
      [
        'run',
        'cpio',
        {
          archive: 'gnu.cpio',
          directory: 'out',
          mode: 'extract',
        },
      ],
      [
        'expectFile',
        'out/hello.txt',
        'hi\n',
      ],
      [
        'writeBytes',
        'bad-field.cpio',
        withProperty(
          '$patched',
          [
            withProperty('$fixture', 'gnu'),
            FOURTEEN,
            'zzzzzzzz',
          ],
        ),
      ],
      [
        'refuse',
        'cpio',
        [{ archive: 'bad-field.cpio', mode: 'list' }, 'archive'],
      ],
      [
        'writeBytes',
        'bad-mode.cpio',
        withProperty(
          '$patched',
          [
            withProperty('$fixture', 'gnu'),
            FOURTEEN,
            '00000001',
          ],
        ),
      ],
      [
        'refuse',
        'cpio',
        [{ archive: 'bad-mode.cpio', mode: 'list' }, 'archive'],
      ],
      [
        'writeBytes',
        'zero-mode.cpio',
        withProperty(
          '$patched',
          [
            withProperty('$fixture', 'gnu'),
            FOURTEEN,
            '00000000',
          ],
        ),
      ],
      [
        'refuse',
        'cpio',
        [{ archive: 'zero-mode.cpio', mode: 'list' }, 'archive'],
      ],
      [
        'writeBytes',
        'bad-size.cpio',
        withProperty(
          '$patched',
          [
            withProperty('$fixture', 'gnu'),
            NUMBER_54,
            'ffffffff',
          ],
        ),
      ],
      [
        'refuse',
        'cpio',
        [{ archive: 'bad-size.cpio', mode: 'list' }, 'archive'],
      ],
      [
        'writeBytes',
        'bad-name-size.cpio',
        withProperty(
          '$patched',
          [
            withProperty('$fixture', 'gnu'),
            NUMBER_94,
            '00000000',
          ],
        ),
      ],
      [
        'refuse',
        'cpio',
        [{ archive: 'bad-name-size.cpio', mode: 'list' }, 'archive'],
      ],
      [
        'writeBytes',
        'unpadded.cpio',
        withProperty('$newc', ['file', 'abc']),
      ],
      [
        'refuse',
        'cpio',
        [{ archive: 'unpadded.cpio', mode: 'list' }, 'archive'],
      ],
      [
        'writeBytes',
        'trailing-junk.cpio',
        withProperty('$concat', [withProperty('$fixture', 'gnu'), 'x']),
      ],
      [
        'refuse',
        'cpio',
        [{ archive: 'trailing-junk.cpio', mode: 'list' }, 'archive'],
      ],
      [
        'writeBytes',
        'empty-bad-name.cpio',
        withProperty(
          '$patched',
          [
            withProperty('$repeat', [NUMBER_48, NUMBER_110]),
            ZERO,
            '070701',
          ],
        ),
      ],
      [
        'refuse',
        'cpio',
        [{ archive: 'empty-bad-name.cpio', mode: 'list' }, 'archive'],
      ],
      [
        'writeBytes',
        'empty-hex-name.cpio',
        withProperty(
          '$patched',
          [
            withProperty(
              '$patched',
              [
                withProperty('$repeat', [NUMBER_48, NUMBER_110]),
                ZERO,
                '070701',
              ],
            ),
            NUMBER_94,
            'ffffffff',
          ],
        ),
      ],
      [
        'refuse',
        'cpio',
        [{ archive: 'empty-hex-name.cpio', mode: 'list' }, 'archive'],
      ],
    ],
  },
];
