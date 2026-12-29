import type { Cage as CagedCage } from '../caged/cage.js';
import type { Options as CageOptions } from '../cage/options.js';
import type { Policy as ProcagePolicy } from './policy/policy.js';
import type { Document as ProcagePolicyDocument } from './policy/document.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Minimal procage module surface imported by the command tool. */
export interface Module {
  readonly cage: (policy: ProcagePolicy, options: Ro<CageOptions>) => CagedCage;
  readonly capabilityGapError?: unknown;
  readonly policy: {
    readonly fromJSON: (document: Ro<ProcagePolicyDocument>) => ProcagePolicy;
    readonly preset: (
      name: 'agent_workspace',
      options: Ro<{ readonly workspace: string }>,
    ) => { readonly toJSON: () => unknown };
  };
}
