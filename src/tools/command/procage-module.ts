import type { CagedCage } from './caged-cage.js';
import type { CageOptions } from './cage-options.js';
import type { PolicyDocument } from './policy-document.js';
import type { ProcagePolicy } from './procage-policy.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Minimal procage module surface imported by the command tool. */
export interface ProcageModule {
  readonly cage: new (policy: Ro<ProcagePolicy>, options: Ro<CageOptions>) => CagedCage;
  readonly capabilityGapError?: unknown;
  readonly policy: {
    readonly fromJSON: (document: Ro<PolicyDocument>) => ProcagePolicy;
    readonly preset: (
      name: 'agent_workspace',
      options: Ro<{ readonly workspace: string }>,
    ) => { readonly toJSON: () => unknown };
  };
}
