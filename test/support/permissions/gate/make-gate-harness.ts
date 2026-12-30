import type { Harness as GateHarness } from '@support/permissions/gate/harness.js';
import { PermissionGate as HostPermissionGate } from '@/core/permissions/host/permission-gate.js';
import { PermissionGateFactory as HostPermissionGateFactory } from '@/core/permissions/host/permission-gate-factory.js';
import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';
import { defaults as permissionGateDefaults } from '@support/permissions/gate/defaults.js';
import { Services as PermissionGateServices } from '@/core/permissions/gate/services.js';
import type { Reader as PermissionRulesReader } from '@/core/permissions/rule/reader.js';
import { RecordingPermissionAssert } from '@support/permissions/recording-permission-assert.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { VcsMarkerProjectRootLocator } from '@/core/sandbox/workspace/vcs-marker-project-root-locator.js';

interface ServiceBundle {
  readonly requests: readonly PermissionAssertInput[];
  readonly services: PermissionGateServices;
}

/**
 * Creates the services.
 *
 * @param sandbox The sandbox input.
 * @param runtime The runtime input.
 * @param rulesReader The rules reader input.
 * @returns The resulting value.
 */
const makeServices = (
  sandbox: Ro<Sandbox>,
  runtime: Ro<TestRuntime>,
  rulesReader?: Ro<PermissionRulesReader>,
): ServiceBundle => {
  const recorder = new RecordingPermissionAssert();
  const services = new PermissionGateServices(
    recorder,
    new VcsMarkerProjectRootLocator(runtime),
    (full: string): string => sandbox.resource(full),
    rulesReader,
  );
  return { requests: recorder.requests, services };
};

/**
 * Creates the harness.
 *
 * @param action The action input.
 * @param sandbox The sandbox input.
 * @param runtime The runtime input.
 * @param rulesReader The rules reader input.
 * @returns The resulting value.
 */
export const makeGateHarness = (
  action: string,
  sandbox: Ro<Sandbox>,
  runtime: Ro<TestRuntime>,
  rulesReader?: Ro<PermissionRulesReader>,
): GateHarness => {
  const bundle: ServiceBundle = makeServices(
    sandbox,
    runtime,
    rulesReader,
  );
  return {
    factory: new HostPermissionGateFactory(bundle.services),
    gate: new HostPermissionGate(
      permissionGateDefaults.context,
      action,
      bundle.services,
    ),
    requests: bundle.requests,
    runtime,
    sandbox,
  };
};
