import type { Outcome as GateOutcome } from '@support/permissions/gate/outcome.js';
import { PermissionGate as HostPermissionGate } from '@/core/permissions/host/permission-gate.js';
import { PermissionGateFactory as HostPermissionGateFactory } from '@/core/permissions/host/permission-gate-factory.js';
import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';
import { defaults as permissionGateDefaults } from '@support/permissions/gate/defaults.js';
import { Services as PermissionGateServices } from '@/core/permissions/gate/services.js';
import type { Reader as PermissionRulesReader } from '@/core/permissions/rule/reader.js';
import { RecordingPermissionAssert } from '@support/permissions/recording-permission-assert.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { VcsMarkerProjectRootLocator } from '@/core/sandbox/workspace/vcs-marker-project-root-locator.js';

interface RequestSummary {
  readonly action: string;
  readonly resources: readonly string[];
  readonly save: readonly string[];
}

interface ServiceBundle {
  readonly requests: readonly PermissionAssertInput[];
  readonly services: PermissionGateServices;
}

interface GateHarness {
  readonly factory: HostPermissionGateFactory;
  readonly gate: HostPermissionGate;
  readonly requests: readonly PermissionAssertInput[];
  readonly runtime: Ro<TestRuntime>;
  readonly sandbox: Ro<Sandbox>;
}

interface SandboxFixtureContext {
  readonly runtime: Ro<TestRuntime>;
  readonly sandbox: Ro<Sandbox>;
}

interface OutsideFixture extends SandboxFixtureContext {
  readonly link: (relative: string, target: string) => Promise<string>;
  readonly outsideDir: string;
  readonly outsideFile: string;
  readonly root: string;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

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

const makeHarness = (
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

const harnessForFixture = (
  action: string,
  fixture: Ro<SandboxFixtureContext>,
  rulesReader?: Ro<PermissionRulesReader>,
): GateHarness => makeHarness(
  action,
  fixture.sandbox,
  fixture.runtime,
  rulesReader,
);

const onlyOutcome = (outcomes: readonly GateOutcome[]): GateOutcome => {
  const result: GateOutcome | undefined = outcomes[SequenceIndexes.first];
  if (typeof result === 'undefined') {
    throw new Error('gate fixture did not produce an outcome');
  }
  return result;
};

const withInternalGate = async (
  action: string,
  run: (harness: Ro<GateHarness>) => Promise<GateOutcome>,
  rulesReader?: Ro<PermissionRulesReader>,
): Promise<GateOutcome> => {
  const outcomes: GateOutcome[] = [];
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    outcomes.push(await run(harnessForFixture(
      action,
      fixture,
      rulesReader,
    )));
  });
  return onlyOutcome(outcomes);
};

const withInternalGateVoid = async (
  action: string,
  run: (harness: Ro<GateHarness>) => Promise<void>,
  rulesReader?: Ro<PermissionRulesReader>,
): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    await run(harnessForFixture(
      action,
      fixture,
      rulesReader,
    ));
  });
};

const withOutsideGate = async (
  action: string,
  run: (harness: Ro<GateHarness>, fixture: Ro<OutsideFixture>) => Promise<GateOutcome>,
): Promise<GateOutcome> => {
  const outcomes: GateOutcome[] = [];
  await sandboxSupport.withSandboxOutside(async (fixture): Promise<void> => {
    outcomes.push(await run(harnessForFixture(action, fixture), fixture));
  });
  return onlyOutcome(outcomes);
};

const summarize = (requests: readonly PermissionAssertInput[]): readonly RequestSummary[] => requests.map(
  (request: PermissionAssertInput): RequestSummary => ({
    action: request.action,
    resources: [...request.resources],
    save: [...request.save],
  }),
);

const expected = (action: string, resources: readonly string[]): RequestSummary => ({
  action,
  resources,
  save: resources,
});

const outcome = (
  name: string,
  expectations: readonly RequestSummary[],
  requests: readonly PermissionAssertInput[],
): GateOutcome => ({
  expected: expectations,
  name,
  raw: [...requests],
  requests: summarize(requests),
});

/** Shared permission gate harness and scenario outcome factory. */
export const fixtures = {
  context: permissionGateDefaults.context,
  expected,
  expectedRules: permissionGateDefaults.expectedRules,
  outcome,
  withInternalGate,
  withInternalGateVoid,
  withOutsideGate,
};
