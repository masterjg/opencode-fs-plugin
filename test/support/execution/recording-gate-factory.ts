import type { PermissionContext } from '@/core/permissions/permission-context.js';
import type { PermissionGateFactory } from '@/core/permissions/permission-gate-factory.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Permission gate factory recording request identity and action. */
export class RecordingGateFactory implements PermissionGateFactory {
  public readonly actions: string[] = [];

  public readonly identities: PermissionContext[] = [];

  public gateFor(identity: Ro<PermissionContext>, action: string): RecordingPermissionGate {
    this.actions.push(action);
    this.identities.push({ ...identity });
    return new RecordingPermissionGate();
  }
}
