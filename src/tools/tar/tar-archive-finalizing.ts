import type * as tar from 'tar-stream';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TarArchivePlan } from './tar-archive-plan.js';

/** Finalizes a tar pack stream, optionally compresses it, and writes the archive. */
export interface TarArchiveFinalizing {
  readonly finalize: (
    ctx: Ro<RunContext>,
    plan: Ro<TarArchivePlan>,
    pack: Ro<tar.Pack>,
  ) => Promise<void>;
}
