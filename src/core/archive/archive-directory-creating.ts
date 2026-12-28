import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Creates archive extraction directories with normalized filesystem errors. */
export interface ArchiveDirectoryCreating {
  readonly make: (ctx: Ro<RunContext>, full: string) => Promise<void>;
}
