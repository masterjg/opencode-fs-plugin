import type { Ro } from '@/core/support/readonly/ro.js';
import type { SedSubstitution } from './sed-substitution.js';

/** Applies parsed sed substitutions to text. */
export interface SedApplying {
  readonly transform: (
    text: string,
    substitutions: Ro<readonly SedSubstitution[]>,
    quiet: boolean,
  ) => string;
}
