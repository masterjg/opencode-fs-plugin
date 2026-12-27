import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TransformMode } from './transform-mode.js';
import type { TransformTask } from './transform-task.js';

/** Resolves gzip-style transform sources and destinations. */
export interface TransformTargetPlanning {
  readonly plan: (
    ctx: Ro<RunContext>,
    paths: readonly string[],
    stdout: boolean,
    mode: Ro<TransformMode>,
  ) => Promise<TransformTask[]>;
}
