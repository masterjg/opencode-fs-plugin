import { TEN } from '../../src/core/numbers.js';
import { withProperty } from '../values.js';

export const PART_1: unknown[] = [
  {
    group: 'final symlink output writes',
    name: 'gates tee and writes the canonical target only when external is allowed',
    steps: [
      [
        'symlink',
        'tee-link',
        withProperty('$outsideFile', true),
      ],
      [
        'untouched',
        'tee',
        { content: 'pwned', paths: ['tee-link'] },
      ],
      [
        'run',
        'tee',
        { content: 'pwned', paths: ['tee-link'] },
      ],
      [
        'expectFile',
        withProperty('$outsideFile', true),
        'pwned',
      ],
      ['expectLink', 'tee-link'],
      [
        'expectRequested',
        'fs_tee',
        withProperty('$outsideFile', true),
      ],
    ],
  },
  {
    group: 'final symlink output writes',
    name: 'gates gzip and gunzip outputs through a symlink',
    steps: [
      [
        'write',
        'gzin',
        'hello',
      ],
      [
        'gzipFile',
        'packed.gz',
        'hello',
      ],
      [
        'symlink',
        'gzin.gz',
        withProperty('$outsideFile', true),
      ],
      [
        'symlink',
        'packed',
        withProperty('$outsideFile', true),
      ],
      ['allUntouched', [['gzip', { paths: ['gzin'] }], ['gunzip', { paths: ['packed.gz'] }]]],
    ],
  },
  {
    group: 'final symlink output writes',
    name: 'gates split, dd and pipe output through a symlink',
    steps: [
      [
        'write',
        'data',
        'hello',
      ],
      [
        'symlink',
        'xaa',
        withProperty('$outsideFile', true),
      ],
      [
        'symlink',
        'dd-out',
        withProperty('$outsideFile', true),
      ],
      [
        'symlink',
        'pipe-out',
        withProperty('$outsideFile', true),
      ],
      [
        'untouched',
        'split',
        {
          bytes: TEN,
          input: 'data',
          prefix: 'x',
        },
      ],
      ['expectExists', 'xaa'],
      [
        'allUntouched',
        [
          ['dd', { input: 'data', output: 'dd-out' }],
          [
            'pipe',
            {
              input: 'hello\n',
              output: 'pipe-out',
              stages: [{ tool: 'rev' }],
            },
          ],
        ],
      ],
    ],
  },
  {
    group: 'final symlink output writes',
    name: 'writes an allowed pipe output with append and rejects a directory sink',
    steps: [
      [
        'write',
        'out.txt',
        'a',
      ],
      [
        'run',
        'pipe',
        {
          append: true,
          input: 'b\n',
          output: 'out.txt',
          stages: [{ tool: 'rev' }],
        },
      ],
      [
        'expectFile',
        'out.txt',
        'ab\n',
      ],
      [
        'refuse',
        'tee',
        [{ content: 'x', paths: ['.'] }, 'not-file'],
      ],
    ],
  },
  {
    group: 'final symlink output writes',
    name: 'streams to an output and wraps a failing stream',
    steps: [['streamCheck']],
  },
];
