import type { ErrorNormalizer } from '../../support/errors/normalizer.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';
import type { SandboxRoots } from '../workspace/roots.js';

/** Sandbox root metadata plus injected runtime and error-normalizer services. */
export interface SandboxContext extends SandboxRoots {
  readonly errors: Ro<ErrorNormalizer>;
  readonly runtime: Ro<Runtime>;
}
