import type { ExecOutcome } from './exec-outcome.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Discovers external write targets reported by sandbox violations. */
export interface ExternalPathDiscovery {
  readonly discover: (ctx: Ro<RunContext>, outcome: Ro<ExecOutcome>) => string[];
}
