import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Creates permission gates scoped to one tool-call identity and action.
 */
export interface Factory {
  gateFor: (identity: Ro<PermissionContext>, action: string) => PermissionGate;
}
