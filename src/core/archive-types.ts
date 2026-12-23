import type { ArchiveEntryKind } from './safe-output.js';
import type { DeepReadonly } from './readonly.js';
import type { fs } from './runtime.js';
import type { ResolvedTarget } from './sandbox.js';
import type { WalkEntry } from './fsutil.js';

/** One archive member: name, mode, ownership, mtime, and payload. */
export interface ArchiveMember {
  readonly data: Buffer;
  readonly gid: number;
  readonly mode: number;
  readonly mtime: number;
  readonly name: string;
  readonly uid: number;
}

/** Stats returned for one filesystem source member. */
type FileStats = Awaited<ReturnType<typeof fs.lstat>>;

/** A filesystem source selected for archive creation. */
export interface SourceMember {
  full: string;
  name: string;
  stats: FileStats;
}

/** Options for collecting a directory's descendants as source members. */
export interface ArchiveWalkOptions {
  readonly concurrency: number;
  readonly include?: ((entry: DeepReadonly<WalkEntry>, member: string) => boolean) | undefined;
  readonly signal: AbortSignal;
}

/** A fully resolved extraction entry ready to be written. */
export interface MaterializedEntry {
  readonly data?: Buffer | undefined;
  readonly kind: ArchiveEntryKind;
  readonly linkname?: string | undefined;
  readonly mode: number;
  readonly target: ResolvedTarget;
}
