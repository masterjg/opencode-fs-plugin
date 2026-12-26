import type { PermissionGate } from '../permissions/permission-gate.js';
import type { RegistrationContext } from './registration-context.js';

/** Immutable per-call dependencies and request state for a tool run. */
export interface RunContext extends RegistrationContext {
  readonly permission: PermissionGate;
  readonly signal: AbortSignal;
  readonly tmpdir: string;
}
