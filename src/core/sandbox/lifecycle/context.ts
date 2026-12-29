import type { Normalizer as ErrorNormalizer } from '../../support/errors/normalizer.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';
import type { Roots as SandboxRoots } from '../workspace/roots.js';

/** Sandbox root metadata plus injected runtime and error-normalizer services. */
export interface Context extends SandboxRoots {
  readonly errors: Ro<ErrorNormalizer>;
  readonly runtime: Ro<Runtime>;
}
