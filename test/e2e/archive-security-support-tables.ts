import {
  ALL_LABELS,
  type ArchiveCase,
  DIRECTORY_LABELS,
} from './archive-security-support-model.js';
import { row, rows } from './archive-security-support-cases.js';

export const PREFLIGHT_CASES: readonly ArchiveCase[] = rows(
  ALL_LABELS,
  'two',
  { paths: ['a', 'b'] },
);
export const MODE_CASES: readonly ArchiveCase[] = rows(
  ALL_LABELS,
  'mode',
  { paths: ['setuid'] },
);
export const DIRECTORY_MODE_CASES: readonly ArchiveCase[] = rows(
  DIRECTORY_LABELS,
  'modes',
  { paths: ['src'] },
);
export const FILE_LINK_CASES: readonly ArchiveCase[] = [
  ...rows(
    DIRECTORY_LABELS,
    'file',
    { input: 'x', member: 'file' },
  ),
  row(
    'ar',
    'file',
    { paths: ['source'] },
  ),
];
export const DIRECTORY_LINK_CASES: readonly ArchiveCase[] = rows(
  DIRECTORY_LABELS,
  'dir',
  { paths: ['dir'] },
);
export const EXTRACTION_CASES: readonly ArchiveCase[] = rows(DIRECTORY_LABELS, 'case', {
  input: 'x',
  member: 'dir/file',
});
