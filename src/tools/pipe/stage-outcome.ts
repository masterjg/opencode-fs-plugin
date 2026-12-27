import type { StageSummary } from '@/tools/pipe/stage-summary.js';

/** Output buffer and summary of one completed pipe stage. */
export interface StageOutcome {
  readonly stdout: Buffer;
  readonly summary: StageSummary;
}
