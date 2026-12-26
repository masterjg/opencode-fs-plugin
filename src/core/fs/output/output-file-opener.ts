import type { FileHandle } from 'node:fs/promises';

/** Opens output files with append or truncate semantics and no-follow safety. */
export interface OutputFileOpener {
  readonly open: (
    full: string,
    append?: boolean,
    mode?: number,
  ) => Promise<FileHandle>;
}
