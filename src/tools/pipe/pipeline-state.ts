import type { StageSummary } from '@/tools/pipe/stage-summary.js';

/** Running pipeline data and completed stage summaries. */
export interface PipelineState {
  readonly data: Buffer | undefined;
  readonly stages: readonly StageSummary[];
}
