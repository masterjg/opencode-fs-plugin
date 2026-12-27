import type { RegistrationContext } from '../core/contracts/registration-context.js';
import type { Ro } from '../core/support/readonly/ro.js';
import type { SetupContext } from './setup-context.js';
import type { ToolTransformHandle } from './tool-transform-handle.js';

/** Registers the full tool catalog through the host transform boundary. */
export interface ToolBatchRegistrar {
  readonly register: (
    context: Ro<SetupContext>,
    registration: Ro<RegistrationContext>,
  ) => Promise<ToolTransformHandle>;
}
