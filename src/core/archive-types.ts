import type { ArchiveEntryKind } from './safe-output.js';
import type { fs } from './runtime.js';
import type { ResolvedTarget } from './sandbox.js';
import type { Ro } from './readonly.js';
import type { WalkEntry } from './fsutil.js';

export type ArchiveMember = { readonly data: Buffer; readonly gid: number }
  & { readonly mode: number; readonly mtime: number }
  & { readonly name: string; readonly uid: number };
type FileStats = Awaited<ReturnType<typeof fs.lstat>>;
export type SourceMember = { full: string; name: string }
  & { stats: FileStats };
export interface ArchiveWalkOptions {
  readonly concurrency: number;
  readonly include?: ((entry: Ro<WalkEntry>, member: string) => boolean) | undefined;
  readonly signal: AbortSignal;
}
export type MaterializedEntry = { readonly data?: Buffer | undefined; readonly kind: ArchiveEntryKind }
  & { readonly linkname?: string | undefined; readonly mode: number }
  & { readonly target: ResolvedTarget };
