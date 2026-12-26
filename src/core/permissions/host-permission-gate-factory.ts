import { HostPermissionGate } from './host-permission-gate.js';
import type { PermissionContext } from './permission-context.js';
import type { PermissionGate } from './permission-gate.js';
import type { PermissionGateFactory } from './permission-gate-factory.js';
import type { PermissionGateServices } from './permission-gate-services.js';
import type { Ro } from '../support/readonly/ro.js';

/** Creates host-backed permission gates from shared services. */
export class HostPermissionGateFactory implements PermissionGateFactory {
  private readonly services: Ro<PermissionGateServices>;

  public constructor(services: Ro<PermissionGateServices>) {
    this.services = services;
  }

  public gateFor(identity: Ro<PermissionContext>, action: string): PermissionGate {
    return new HostPermissionGate(
      identity,
      action,
      this.services,
    );
  }
}
