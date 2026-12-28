import type { Buf } from '@/core/support/readonly/buf.js';
import type { FileType } from '@/core/fs/file-type.js';

/** Matches content buffers against one file-type classification rule. */
export interface FileTypeMatching {
  readonly match: (data: Buf) => FileType | undefined;
}
