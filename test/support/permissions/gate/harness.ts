import type { PermissionGate as HostPermissionGate } from '@/core/permissions/host/permission-gate.js';
import type {
  PermissionGateFactory as HostPermissionGateFactory,
} from '@/core/permissions/host/permission-gate-factory.js';
import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { TestRuntime } from '@support/test-runtime.js';

/**
 * Permission gate harness shared by fixture helpers.
 */
export interface Harness {
  readonly factory: HostPermissionGateFactory;
  readonly gate: HostPermissionGate;
  readonly requests: readonly PermissionAssertInput[];
  readonly runtime: Ro<TestRuntime>;
  readonly sandbox: Ro<Sandbox>;
}
