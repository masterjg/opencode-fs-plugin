import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Writes one extracted archive file with a safe mode. */
export interface ArchiveFileWriting {
  readonly write: (
    ctx: Ro<RunContext>,
    full: string,
    data: Buf,
    mode: number,
  ) => Promise<void>;
}
