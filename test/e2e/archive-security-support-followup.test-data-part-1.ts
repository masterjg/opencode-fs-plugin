import {
  ARCHIVE_STEP_4,
  ARCHIVE_STEP_5,
  ARCHIVE_STEP_6,
} from './archive-steps.js';
import { withProperty } from '../values.js';

export const PART_1: unknown[] = [
  {
    group: 'follow-up hardening',
    name: 'gates a cpio file source by its containing external directory',
    steps: [
      [
        'untouched',
        'cpio',
        {
          archive: 'source.cpio',
          directory: withProperty('$outside', ''),
          mode: 'create',
          paths: [withProperty('$outsideFile', true)],
        },
      ],
      ['expectMissing', 'source.cpio'],
    ],
  },
  {
    group: 'follow-up hardening',
    name: 'preserves stable not-file codes for ar and dd directory outputs',
    steps: [
      [
        'ar',
        'member.a',
        ['file', 'x'],
      ],
      ['mkdir', 'archive-out/file'],
      [
        'refuse',
        'ar',
        [
          {
            archive: 'member.a',
            directory: 'archive-out',
            mode: 'extract',
          },
          'not-file',
        ],
      ],
      [
        'write',
        'data',
        'x',
      ],
      ['mkdir', 'dd-out'],
      [
        'refuse',
        'dd',
        [{ input: 'data', output: 'dd-out' }, 'not-file'],
      ],
    ],
  },
  {
    group: 'follow-up hardening',
    name: 'retries partial writes and rejects zero progress',
    steps: [['partialWrites']],
  },
  {
    group: 'follow-up hardening',
    name: 'surfaces an aborted signal as interrupted before writing',
    steps: [
      ARCHIVE_STEP_4,
      [
        'interrupted',
        'tee',
        { content: 'x', paths: ['aborted'] },
      ],
      ['expectMissing', 'aborted'],
      [
        'write',
        'input',
        'x',
      ],
      [
        'interrupted',
        'cpio',
        {
          archive: 'aborted.cpio',
          mode: 'create',
          paths: ['input'],
        },
      ],
      ['expectMissing', 'aborted.cpio'],
    ],
  },
  {
    group: 'follow-up hardening',
    name: 'honors tar create directory and nested source member names',
    steps: [
      ['mkdir', 'base/dir/sub'],
      [
        'write',
        'base/dir/sub/file',
        'base',
      ],
      ARCHIVE_STEP_5,
      ARCHIVE_STEP_6,
      [
        'tarMembers',
        'base.tar',
        [['dir/sub'], ['base', ['dir/sub', 'dir/sub/file']]],
      ],
      [
        'tarMembers',
        'nested.tar',
        [['dir/sub'], [null, ['dir/sub', 'dir/sub/file']]],
      ],
      [
        'tarMembers',
        'absolute.tar',
        [[withProperty('$root', 'base/dir/sub')], ['base', ['dir/sub', 'dir/sub/file']]],
      ],
      [
        'tarMembers',
        'absolute-root.tar',
        [[withProperty('$root', 'dir/sub')], ['base', ['dir/sub', 'dir/sub/file']]],
      ],
      [
        'run',
        'tar',
        {
          archive: 'base.tar',
          directory: 'out',
          mode: 'extract',
        },
      ],
      [
        'expectFile',
        'out/dir/sub/file',
        'base',
      ],
    ],
  },
];
