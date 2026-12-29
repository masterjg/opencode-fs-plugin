import type { Factory as BasePermissionGateFactory } from '../gate/factory.js';
import { PermissionGate as HostPermissionGate } from './permission-gate.js';
import type { Context as PermissionContext } from '../context.js';
import type { Gate as PermissionGate } from '../gate/gate.js';
import type { Services as PermissionGateServices } from '../gate/services.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Creates host-backed permission gates from shared services. */
export class PermissionGateFactory implements BasePermissionGateFactory {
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
