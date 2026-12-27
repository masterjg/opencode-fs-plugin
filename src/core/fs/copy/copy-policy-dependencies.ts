import type { OptionalLstatReader } from './optional-lstat-reader.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { StatNumberConverter } from '../paths/stat-number-converter.js';

/** Collaborators required by the safe copy target policy. */
export interface CopyPolicyDependencies {
  readonly numbers: Ro<StatNumberConverter>;
  readonly optionalLstat: Ro<OptionalLstatReader>;
}
