import { OCTAL_100644, OCTAL_120777 } from '../../src/core/numbers-base.js';

/** Builds a tar or cpio extraction decision step targeting the out directory. */
export const archiveExtractStep = (
  action: 'deny' | 'refuse',
  tool: string,
  archive: string,
  reason: string,
): unknown[] => [
  action,
  tool,
  [
    {
      archive,
      directory: 'out',
      mode: 'extract',
    },
    reason,
  ],
];

/** Builds an unzip extraction decision step targeting the out directory. */
export const zipExtractStep = (
  action: 'deny' | 'refuse',
  archive: string,
  reason: string,
): unknown[] => [
  action,
  'unzip',
  [{ archive, directory: 'out' }, reason],
];

/** Shared archive members that place a file beneath an archive-created symlink. */
export const SYMLINK_ESCAPE_MEMBERS: unknown[] = [
  {
    mode: OCTAL_120777,
    name: 'link',
    target: 'sub',
  },
  {
    data: 'pwned',
    mode: OCTAL_100644,
    name: 'link/file',
  },
];

/** Shared tar and cpio create request for an external archive-link symlink. */
export const ARCHIVE_LINK_CREATE: Readonly<Record<string, unknown>> = {
  archive: 'archive-link',
  input: 'x',
  member: 'member',
  mode: 'create',
};
