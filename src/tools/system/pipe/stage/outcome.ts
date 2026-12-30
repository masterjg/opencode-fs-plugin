import type { Summary as PipeStageSummary } from '@/tools/system/pipe/stage/summary.js';

/**
 * Output buffer and summary of one completed pipe stage.
 */
export interface Outcome {
  readonly stdout: Buffer;
  readonly summary: PipeStageSummary;
}
