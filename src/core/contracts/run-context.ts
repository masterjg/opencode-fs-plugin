import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';

/**
 * Immutable per-call dependencies and request state for a tool run.
 */
export interface RunContext extends RegistrationContext {
  readonly agent?: string;
  readonly id?: string;
  readonly messageID?: string;
  readonly permission: PermissionGate;
  readonly permissionFor: (action: string) => PermissionGate;
  readonly sessionID?: string;
  readonly signal: AbortSignal;
  readonly tmpdir: string;
}
