import type { RegistrationContext } from '../core/contracts/registration-context.js';
import type { Ro } from '../core/support/readonly/ro.js';
import type { Sandbox } from '../core/sandbox/lifecycle/sandbox.js';
import type { SetupContext } from './setup-context.js';

/** Builds plugin-scoped registration dependencies from the host setup context. */
export interface RegistrationContextFactory {
  readonly create: (context: Ro<SetupContext>, sandbox: Ro<Sandbox>) => Promise<RegistrationContext>;
}
