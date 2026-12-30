import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Factory as PermissionGateFactory } from '@/core/permissions/gate/factory.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Permission gate factory recording request identity and action.
 */
export class RecordingGateFactory implements PermissionGateFactory {
  public readonly actions: string[] = [];

  public readonly identities: PermissionContext[] = [];

  /**
   * Handles the gate for operation.
   *
   * @param identity The identity input.
   * @param action The action input.
   * @returns The resulting value.
   */
  public gateFor(identity: Ro<PermissionContext>, action: string): RecordingPermissionGate {
    this.actions.push(action);
    this.identities.push({ ...identity });
    return new RecordingPermissionGate();
  }
}
