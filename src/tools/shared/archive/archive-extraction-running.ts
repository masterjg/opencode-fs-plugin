import type { ArchivePlan } from './archive-plan.js';
import type { ExtractionRun } from './extraction-run.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Runs one planned archive extraction pipeline end to end. */
export interface ArchiveExtractionRunning {
  readonly run: <TSource, TPlan extends ArchivePlan>(
    ctx: Ro<RunContext>,
    run: ExtractionRun<TSource, TPlan>,
  ) => Promise<string[]>;
}
