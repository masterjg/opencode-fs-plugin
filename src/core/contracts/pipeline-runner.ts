import type { PipeStage } from './pipe-stage.js';
import type { Ro } from '../support/readonly/ro.js';
import type { RunContext } from './run-context.js';

/** Runs an ordered pipeline of byte-buffer tool stages. */
export interface PipelineRunner {
  run(ctx: Ro<RunContext>, stages: readonly Ro<PipeStage>[], input?: Buffer): Promise<Buffer>;
}
