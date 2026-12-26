import type { Buf } from '../support/readonly/buf.js';
import type { PipeStage } from './pipe-stage.js';
import type { Ro } from '../support/readonly/ro.js';
import type { RunContext } from './run-context.js';

/** Runs an ordered pipeline of byte-buffer tool stages. */
export interface PipelineRunner {
  readonly run: (
    ctx: Ro<RunContext>,
    stages: readonly Ro<PipeStage>[],
    input?: Buf,
  ) => Promise<Buffer>;
}
