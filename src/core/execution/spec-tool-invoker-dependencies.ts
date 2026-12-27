import type { InvocationServices } from './invocation-services.js';
import type { RegistrationContext } from '../contracts/registration-context.js';
import type { Ro } from '../support/readonly/ro.js';

/** Collaborators required by the specification tool invoker. */
export interface SpecToolInvokerDependencies extends InvocationServices {
  readonly registration: Ro<RegistrationContext>;
}
