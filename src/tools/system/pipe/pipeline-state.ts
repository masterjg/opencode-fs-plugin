import type { Summary as PipeStageSummary } from '@/tools/system/pipe/stage/summary.js';

/**
 * Running pipeline data and completed stage summaries.
 */
export interface PipelineState {
  readonly data: Buffer | undefined;
  readonly stages: readonly PipeStageSummary[];
}
