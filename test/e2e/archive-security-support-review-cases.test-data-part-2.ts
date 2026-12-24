import {
  ARCHIVE_STEP_23,
  ARCHIVE_STEP_24,
  ARCHIVE_STEP_25,
  ARCHIVE_STEP_26,
  ARCHIVE_STEP_27,
  ARCHIVE_STEP_28,
  ARCHIVE_STEP_3,
  ARCHIVE_STEP_7,
  ARCHIVE_STEP_8,
} from './archive-steps.js';
import { archiveExtractStep, zipExtractStep } from './archive-fixture-builders.js';
import { withProperty } from '../values.js';

export const PART_2: unknown[] = [
  {
    group: 'final review hardening',
    name: 'refuses a zip file destination final symlink',
    steps: [
      [
        'run',
        'zip',
        {
          archive: 'file.zip',
          input: 'x',
          member: 'file',
        },
      ],
      ARCHIVE_STEP_3,
      ARCHIVE_STEP_23,
      zipExtractStep(
        'refuse',
        'file.zip',
        'archive',
      ),
      ARCHIVE_STEP_24,
      ARCHIVE_STEP_8,
      ARCHIVE_STEP_25,
      ARCHIVE_STEP_26,
    ],
  },
  {
    group: 'final review hardening',
    name: 'refuses a cpio file destination final symlink',
    steps: [
      [
        'run',
        'cpio',
        {
          archive: 'file.cpio',
          input: 'x',
          member: 'file',
          mode: 'create',
        },
      ],
      ARCHIVE_STEP_3,
      ARCHIVE_STEP_23,
      archiveExtractStep(
        'refuse',
        'cpio',
        'file.cpio',
        'archive',
      ),
      ARCHIVE_STEP_24,
      ARCHIVE_STEP_8,
      ARCHIVE_STEP_25,
      ARCHIVE_STEP_26,
    ],
  },
  {
    group: 'final review hardening',
    name: 'refuses a ar file destination final symlink',
    steps: [
      [
        'write',
        'source',
        'x',
      ],
      [
        'run',
        'ar',
        {
          archive: 'file.a',
          mode: 'create',
          paths: ['source'],
        },
      ],
      ARCHIVE_STEP_3,
      [
        'symlink',
        'out/source',
        withProperty('$outsideFile', true),
      ],
      [
        'refuse',
        'ar',
        [
          {
            archive: 'file.a',
            directory: 'out',
            mode: 'extract',
          },
          'archive',
        ],
      ],
      ['expectNoRequest', 'out/source'],
      ARCHIVE_STEP_8,
      [
        'expectLink',
        'out/source',
        true,
      ],
      ARCHIVE_STEP_26,
    ],
  },
  {
    group: 'final review hardening',
    name: 'refuses a tar directory destination final symlink',
    steps: [
      ARCHIVE_STEP_27,
      [
        'run',
        'tar',
        {
          archive: 'dir.tar',
          mode: 'create',
          paths: ['dir'],
        },
      ],
      ARCHIVE_STEP_7,
      archiveExtractStep(
        'refuse',
        'tar',
        'dir.tar',
        'archive',
      ),
      ARCHIVE_STEP_28,
      ARCHIVE_STEP_8,
    ],
  },
];
