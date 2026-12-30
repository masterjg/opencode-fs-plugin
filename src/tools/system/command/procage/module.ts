import type { Cage as CagedCage } from '@/tools/system/command/caged/cage.js';
import type { Options as CageOptions } from '@/tools/system/command/cage/options.js';
import type { Policy as ProcagePolicy } from '@/tools/system/command/procage/policy/policy.js';
import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Minimal procage module surface imported by the command tool.
 */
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
