import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Reads a tar archive file and optionally decompresses gzip bytes. */
export interface TarArchiveReading {
  readonly read: (
    ctx: Ro<RunContext>,
    full: string,
    useGzip: boolean,
  ) => Promise<Buffer>;
}
