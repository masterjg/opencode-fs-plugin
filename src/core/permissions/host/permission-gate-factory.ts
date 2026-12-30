import type { Factory as BasePermissionGateFactory } from '@/core/permissions/gate/factory.js';
import { PermissionGate as HostPermissionGate } from '@/core/permissions/host/permission-gate.js';
import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Services as PermissionGateServices } from '@/core/permissions/gate/services.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Creates host-backed permission gates from shared services.
 */
export class PermissionGateFactory implements BasePermissionGateFactory {
  private readonly services: Ro<PermissionGateServices>;

  /**
   * Creates the permission gate factory instance.
   *
   * @param services The services input.
   */
  public constructor(services: Ro<PermissionGateServices>) {
    this.services = services;
  }

  /**
   * Handles the gate for operation.
   *
   * @param identity The identity input.
   * @param action The action input.
   * @returns The resulting value.
   */
  public gateFor(identity: Ro<PermissionContext>, action: string): PermissionGate {
    return new HostPermissionGate(
      identity,
      action,
      this.services,
    );
  }
}
