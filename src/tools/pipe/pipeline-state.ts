import type { PipeStageSummary } from '@/tools/pipe/pipe-stage-summary.js';

/** Running pipeline data and completed stage summaries. */
export interface PipelineState {
  readonly data: Buffer | undefined;
  readonly stages: readonly PipeStageSummary[];
}
