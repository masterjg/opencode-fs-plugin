import {
  ARCHIVE_STEP_10,
  ARCHIVE_STEP_11,
  ARCHIVE_STEP_12,
  ARCHIVE_STEP_13,
  ARCHIVE_STEP_3,
  ARCHIVE_STEP_8,
  ARCHIVE_STEP_9,
} from './archive-steps.js';
import { archiveExtractStep, zipExtractStep } from './archive-fixture-builders.js';

export const PART_1: unknown[] = [
  {
    group: 'archive read permission',
    name: 'gates tar list and extract on the resolved archive target',
    steps: [
      [
        'run',
        'tar',
        {
          archive: 'real.tar',
          input: 'x',
          member: 'file',
          mode: 'create',
        },
      ],
      ['externalArchive', 'real.tar'],
      [
        'deny',
        'tar',
        [{ archive: 'archive.tar', mode: 'list' }, 'external'],
      ],
      archiveExtractStep(
        'deny',
        'tar',
        'archive.tar',
        'external',
      ),
      ['expectMissing', 'out/file'],
    ],
  },
  {
    group: 'archive read permission',
    name: 'gates unzip list on the resolved archive target',
    steps: [
      [
        'run',
        'zip',
        {
          archive: 'real.zip',
          input: 'x',
          member: 'file',
        },
      ],
      ['externalArchive', 'real.zip'],
      [
        'deny',
        'unzip',
        [{ archive: 'archive.zip', mode: 'list' }, 'external'],
      ],
    ],
  },
  {
    group: 'archive extraction escapes',
    name: 'gates a tar extraction root symlink and a child symlink escape',
    steps: [
      [
        'run',
        'tar',
        {
          archive: 'case.tar',
          input: 'x',
          member: 'dir/file',
          mode: 'create',
        },
      ],
      ARCHIVE_STEP_9,
      archiveExtractStep(
        'deny',
        'tar',
        'case.tar',
        'basic',
      ),
      ARCHIVE_STEP_10,
      ARCHIVE_STEP_11,
      ARCHIVE_STEP_3,
      ARCHIVE_STEP_12,
      archiveExtractStep(
        'deny',
        'tar',
        'case.tar',
        'external',
      ),
      ARCHIVE_STEP_8,
      ARCHIVE_STEP_13,
    ],
  },
  {
    group: 'archive extraction escapes',
    name: 'gates a zip extraction root symlink and a child symlink escape',
    steps: [
      [
        'run',
        'zip',
        {
          archive: 'case.zip',
          input: 'x',
          member: 'dir/file',
        },
      ],
      ARCHIVE_STEP_9,
      zipExtractStep(
        'deny',
        'case.zip',
        'basic',
      ),
      ARCHIVE_STEP_10,
      ARCHIVE_STEP_11,
      ARCHIVE_STEP_3,
      ARCHIVE_STEP_12,
      zipExtractStep(
        'deny',
        'case.zip',
        'external',
      ),
      ARCHIVE_STEP_8,
      ARCHIVE_STEP_13,
    ],
  },
];
