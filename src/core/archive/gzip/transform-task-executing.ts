import type { GzipTransformInput } from './gzip-transform-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TransformMode } from './transform-mode.js';
import type { TransformTask } from './transform-task.js';

/** Executes one resolved gzip-style transform task. */
export interface TransformTaskExecuting {
  readonly execute: (
    ctx: Ro<RunContext>,
    input: Ro<GzipTransformInput>,
    mode: Ro<TransformMode>,
    task: Ro<TransformTask>,
  ) => Promise<Buffer>;
}
