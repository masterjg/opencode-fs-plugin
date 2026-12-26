import { absoluteFor } from './absolute-for.js';
import type { ResolvedTarget } from './resolved-target.js';
import { resolveForWriteStep } from './resolve-for-write-step.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxContext } from './sandbox-context.js';
import type { WriteState } from './write-state.js';
import { ZERO } from '../support/numbers/zero.js';

/** Resolves a target for writing, following final symlinks to their referents. */
export const resolveForWriteTarget = async (context: Ro<SandboxContext>, target: string): Promise<ResolvedTarget> => {
  const abs: string = absoluteFor(context, target);
  const state: WriteState = { ...context, target };
  return await resolveForWriteStep(
    state,
    abs,
    ZERO,
  );
};
