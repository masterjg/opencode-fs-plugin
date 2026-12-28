import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Reads an archive file from the runtime filesystem. */
export interface ArchiveFileReading {
  readonly read: (ctx: Ro<RunContext>, full: string) => Promise<Buffer>;
}
