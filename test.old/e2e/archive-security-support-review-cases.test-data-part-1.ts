import {
  ARCHIVE_STEP_19,
  ARCHIVE_STEP_20,
  ARCHIVE_STEP_21,
  ARCHIVE_STEP_22,
  ARCHIVE_STEP_23,
  ARCHIVE_STEP_24,
  ARCHIVE_STEP_25,
  ARCHIVE_STEP_26,
  ARCHIVE_STEP_3,
  ARCHIVE_STEP_8,
} from './archive-steps.js';
import { archiveExtractStep } from './archive-fixture-builders.js';

export const PART_1: unknown[] = [
  {
    group: 'final review hardening',
    name: 'plans every tar extraction target before writing',
    steps: [
      ARCHIVE_STEP_19,
      ARCHIVE_STEP_20,
      [
        'run',
        'tar',
        {
          archive: 'two.tar',
          mode: 'create',
          paths: ['a', 'b'],
        },
      ],
      [
        'preflight',
        'tar',
        [
          {
            archive: 'two.tar',
            directory: 'out',
            mode: 'extract',
          },
          'fs_tar',
        ],
      ],
      ARCHIVE_STEP_21,
      ARCHIVE_STEP_22,
    ],
  },
  {
    group: 'final review hardening',
    name: 'plans every zip extraction target before writing',
    steps: [
      ARCHIVE_STEP_19,
      ARCHIVE_STEP_20,
      [
        'run',
        'zip',
        { archive: 'two.zip', paths: ['a', 'b'] },
      ],
      [
        'preflight',
        'unzip',
        [{ archive: 'two.zip', directory: 'out' }, 'fs_unzip'],
      ],
      ARCHIVE_STEP_21,
      ARCHIVE_STEP_22,
    ],
  },
  {
    group: 'final review hardening',
    name: 'plans every cpio extraction target before writing',
    steps: [
      ARCHIVE_STEP_19,
      ARCHIVE_STEP_20,
      [
        'run',
        'cpio',
        {
          archive: 'two.cpio',
          mode: 'create',
          paths: ['a', 'b'],
        },
      ],
      [
        'preflight',
        'cpio',
        [
          {
            archive: 'two.cpio',
            directory: 'out',
            mode: 'extract',
          },
          'fs_cpio',
        ],
      ],
      ARCHIVE_STEP_21,
      ARCHIVE_STEP_22,
    ],
  },
  {
    group: 'final review hardening',
    name: 'plans every ar extraction target before writing',
    steps: [
      ARCHIVE_STEP_19,
      ARCHIVE_STEP_20,
      [
        'run',
        'ar',
        {
          archive: 'two.a',
          mode: 'create',
          paths: ['a', 'b'],
        },
      ],
      [
        'preflight',
        'ar',
        [
          {
            archive: 'two.a',
            directory: 'out',
            mode: 'extract',
          },
          'fs_ar',
        ],
      ],
      ARCHIVE_STEP_21,
      ARCHIVE_STEP_22,
    ],
  },
  {
    group: 'final review hardening',
    name: 'refuses a tar file destination final symlink',
    steps: [
      [
        'run',
        'tar',
        {
          archive: 'file.tar',
          input: 'x',
          member: 'file',
          mode: 'create',
        },
      ],
      ARCHIVE_STEP_3,
      ARCHIVE_STEP_23,
      archiveExtractStep(
        'refuse',
        'tar',
        'file.tar',
        'archive',
      ),
      ARCHIVE_STEP_24,
      ARCHIVE_STEP_8,
      ARCHIVE_STEP_25,
      ARCHIVE_STEP_26,
    ],
  },
];
