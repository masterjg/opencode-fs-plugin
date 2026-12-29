import type { PipeStageSummary } from '@/tools/system/pipe/stage/summary.js';

/** Output buffer and summary of one completed pipe stage. */
export interface PipeStageOutcome {
  readonly stdout: Buffer;
  readonly summary: PipeStageSummary;
}
