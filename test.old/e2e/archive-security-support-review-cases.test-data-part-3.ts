import {
  ARCHIVE_STEP_27,
  ARCHIVE_STEP_28,
  ARCHIVE_STEP_29,
  ARCHIVE_STEP_30,
  ARCHIVE_STEP_31,
  ARCHIVE_STEP_32,
  ARCHIVE_STEP_33,
  ARCHIVE_STEP_7,
  ARCHIVE_STEP_8,
} from './archive-steps.js';
import { archiveExtractStep, zipExtractStep } from './archive-fixture-builders.js';

export const PART_3: unknown[] = [
  {
    group: 'final review hardening',
    name: 'refuses a zip directory destination final symlink',
    steps: [
      ARCHIVE_STEP_27,
      [
        'run',
        'zip',
        { archive: 'dir.zip', paths: ['dir'] },
      ],
      ARCHIVE_STEP_7,
      zipExtractStep(
        'refuse',
        'dir.zip',
        'archive',
      ),
      ARCHIVE_STEP_28,
      ARCHIVE_STEP_8,
    ],
  },
  {
    group: 'final review hardening',
    name: 'refuses a cpio directory destination final symlink',
    steps: [
      ARCHIVE_STEP_27,
      [
        'run',
        'cpio',
        {
          archive: 'dir.cpio',
          mode: 'create',
          paths: ['dir'],
        },
      ],
      ARCHIVE_STEP_7,
      archiveExtractStep(
        'refuse',
        'cpio',
        'dir.cpio',
        'archive',
      ),
      ARCHIVE_STEP_28,
      ARCHIVE_STEP_8,
    ],
  },
  {
    group: 'final review hardening',
    name: 'strips setuid/setgid on tar extraction',
    steps: [
      ARCHIVE_STEP_29,
      ARCHIVE_STEP_30,
      ARCHIVE_STEP_31,
      [
        'run',
        'tar',
        {
          archive: 'mode.tar',
          mode: 'create',
          paths: ['setuid'],
        },
      ],
      [
        'run',
        'tar',
        {
          archive: 'mode.tar',
          directory: 'out',
          mode: 'extract',
        },
      ],
      ARCHIVE_STEP_32,
      ARCHIVE_STEP_33,
    ],
  },
  {
    group: 'final review hardening',
    name: 'strips setuid/setgid on zip extraction',
    steps: [
      ARCHIVE_STEP_29,
      ARCHIVE_STEP_30,
      ARCHIVE_STEP_31,
      [
        'run',
        'zip',
        { archive: 'mode.zip', paths: ['setuid'] },
      ],
      [
        'run',
        'unzip',
        { archive: 'mode.zip', directory: 'out' },
      ],
      ARCHIVE_STEP_32,
      ARCHIVE_STEP_33,
    ],
  },
  {
    group: 'final review hardening',
    name: 'strips setuid/setgid on cpio extraction',
    steps: [
      ARCHIVE_STEP_29,
      ARCHIVE_STEP_30,
      ARCHIVE_STEP_31,
      [
        'run',
        'cpio',
        {
          archive: 'mode.cpio',
          mode: 'create',
          paths: ['setuid'],
        },
      ],
      [
        'run',
        'cpio',
        {
          archive: 'mode.cpio',
          directory: 'out',
          mode: 'extract',
        },
      ],
      ARCHIVE_STEP_32,
      ARCHIVE_STEP_33,
    ],
  },
];
