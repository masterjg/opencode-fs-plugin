import type { PermissionContext } from './permission-context.js';
import type { PermissionGate } from './permission-gate.js';
import type { Ro } from '../support/readonly/ro.js';

/** Creates permission gates scoped to one tool-call identity and action. */
export interface PermissionGateFactory {
  gateFor: (identity: Ro<PermissionContext>, action: string) => PermissionGate;
}
