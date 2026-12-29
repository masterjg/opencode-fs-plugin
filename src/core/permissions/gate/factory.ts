import type { Context as PermissionContext } from '../context.js';
import type { Gate as PermissionGate } from './gate.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Creates permission gates scoped to one tool-call identity and action. */
export interface Factory {
  gateFor: (identity: Ro<PermissionContext>, action: string) => PermissionGate;
}
