import type * as tar from 'tar-stream';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Visits every tar archive entry with its header and buffered payload. */
export interface TarEntryWalking {
  readonly walk: (
    ctx: Ro<RunContext>,
    buffer: Buf,
    visit: (header: Ro<tar.Header>, data: Buf) => void | Promise<void>,
  ) => Promise<void>;
}
