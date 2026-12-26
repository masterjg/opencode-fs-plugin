import {
  ARCHIVE_STEP_17,
  ARCHIVE_STEP_18,
  ARCHIVE_STEP_19,
  ARCHIVE_STEP_20,
  ARCHIVE_STEP_3,
  ARCHIVE_STEP_4,
  ARCHIVE_STEP_5,
  ARCHIVE_STEP_6,
} from './archive-steps.js';
import { archiveExtractStep } from './archive-fixture-builders.js';
import { OCTAL_120777 } from '../../src/core/numbers-base.js';
import { withProperty } from '../values.js';

export const ARCHIVE_CASES_1: unknown[] = [
  {
    group: 'final review hardening',
    name: 'refuses an archive symlink entry over an existing destination',
    steps: [
      [
        'cpio',
        'symlink.cpio',
        [
          {
            mode: OCTAL_120777,
            name: 'link',
            target: 'target',
          },
        ],
      ],
      ARCHIVE_STEP_3,
      [
        'write',
        'out/link',
        'keep',
      ],
      archiveExtractStep(
        'refuse',
        'cpio',
        'symlink.cpio',
        'archive',
      ),
      [
        'expectFile',
        'out/link',
        'keep',
      ],
      [
        'expectLink',
        'out/link',
        false,
      ],
    ],
  },
  {
    group: 'final review hardening',
    name: 'emits safe cpio names for nested and external sources',
    steps: [
      ARCHIVE_STEP_5,
      ARCHIVE_STEP_6,
      [
        'cpioNames',
        'nested.cpio',
        [['dir/sub'], 'dir/sub\ndir/sub/file\n'],
      ],
      [
        'run',
        'cpio',
        {
          archive: 'nested.cpio',
          directory: 'out',
          mode: 'extract',
        },
      ],
      [
        'expectFile',
        'out/dir/sub/file',
        'nested',
      ],
      [
        'cpioNames',
        'external.cpio',
        [[withProperty('$outsideFile', true)], 'target.txt\n'],
      ],
      [
        'run',
        'cpio',
        {
          archive: 'external.cpio',
          directory: 'external-out',
          mode: 'extract',
        },
      ],
      [
        'expectFile',
        'external-out/target.txt',
        'outside-original',
      ],
      [
        'cpioNames',
        'unsafe.cpio',
        [[withProperty('$relativeOutside', true)], 'target.txt\n'],
      ],
    ],
  },
  {
    group: 'final review hardening',
    name: 'validates cpio hex field boundaries',
    steps: [['hexFieldCheck']],
  },
  {
    group: 'final review hardening',
    name: 'aborts archive list collection, diff planning, and pipe stages',
    steps: [
      ARCHIVE_STEP_19,
      ARCHIVE_STEP_20,
      [
        'run',
        'tar',
        {
          archive: 'list.tar',
          mode: 'create',
          paths: ['a', 'b'],
        },
      ],
      [
        'run',
        'zip',
        { archive: 'list.zip', paths: ['a', 'b'] },
      ],
      ARCHIVE_STEP_4,
      [
        'interrupted',
        'tar',
        { archive: 'list.tar', mode: 'list' },
      ],
      ['midListAbort'],
      [
        'interrupted',
        'unzip',
        { archive: 'list.zip', mode: 'list' },
      ],
      ARCHIVE_STEP_17,
      ARCHIVE_STEP_18,
      [
        'write',
        'left/f',
        'x',
      ],
      [
        'write',
        'right/f',
        'x',
      ],
      [
        'interrupted',
        'diff',
        {
          left: 'left',
          recursive: true,
          right: 'right',
        },
      ],
      [
        'interrupted',
        'pipe',
        {
          input: 'x\n',
          output: 'pipe-out',
          stages: [{ tool: 'rev' }],
        },
      ],
      ['expectMissing', 'pipe-out'],
    ],
  },
  {
    group: 'final review hardening',
    name: 'preserves empty pipe output for a non-Buffer stage result',
    steps: [['malformedPipe']],
  },
];
