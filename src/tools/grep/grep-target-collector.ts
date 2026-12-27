import type { GrepInput } from './grep-input.js';
import type { GrepTarget } from './grep-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Collects readable grep file targets from input paths and globs. */
export interface GrepTargetCollector {
  readonly collect: (
    ctx: Ro<RunContext>,
    input: Ro<GrepInput>,
    paths: readonly string[],
  ) => Promise<GrepTarget[]>;
}
