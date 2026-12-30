import * as path from 'node:path';
import { FlagDetector as BackgroundFlagDetector } from '@/core/execution/background/flag-detector.js';
import {
  FlagSchemaDecorator as BackgroundFlagSchemaDecorator,
} from '@/core/execution/background/flag-schema-decorator.js';
import { BinaryAwareResultRenderer } from '@/core/execution/binary-aware-result-renderer.js';
import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import { buildDemoTool } from '@support/execution/build-demo-tool.js';
import { ConcurrencyLimits } from '@support/concurrency-limits.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { InvokerFixture } from '@support/execution/invoker-fixture.js';
import { JobBackgroundRunner } from '@/core/execution/background/job-background-runner.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import { NormalizingErrorMapper } from '@/core/execution/normalizing-error-mapper.js';
import type { Factory as PermissionGateFactory } from '@/core/permissions/gate/factory.js';
import { RecordingGateFactory } from '@support/execution/recording-gate-factory.js';
import { RecordingInvocationLog } from '@support/execution/recording-invocation-log.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { JobManagerFactory as RuntimeJobManagerFactory } from '@/core/jobs/runtime/job-manager-factory.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { SpecToolInvoker } from '@/core/execution/spec-tool-invoker.js';
import type { ExecutionContext as ToolExecutionContext } from '@/core/contracts/tool/execution-context.js';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';

interface SandboxFixture {
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Sandbox;
}

type InvokerComponents = Omit<InvokerFixture, 'runtime' | 'sandbox'>;

/**
 * Creates the registration.
 *
 * @param fixture The fixture input.
 * @param jobs The jobs input.
 * @param gates The gates input.
 * @returns The resulting value.
 */
const createRegistration = (
  fixture: Ro<SandboxFixture>,
  jobs: Ro<JobManager>,
  gates: Ro<PermissionGateFactory>,
): RegistrationContext => ({
  commandEnvFiles: [],
  commandEnvVars: {},
  commandPaths: [],
  concurrency: ConcurrencyLimits.sequential,
  jobs,
  permissionGates: gates,
  runtime: fixture.runtime,
  sandbox: fixture.sandbox,
  tasks: new BoundedConcurrencyController(ConcurrencyLimits.sequential),
});

/**
 * Creates the spec invoker.
 *
 * @param registration The registration input.
 * @param builder The builder input.
 * @returns The resulting value.
 */
const createSpecInvoker = (
  registration: Ro<RegistrationContext>,
  builder: Ro<TypeBoxSchemaBuilder>,
): SpecToolInvoker => new SpecToolInvoker({
  background: new JobBackgroundRunner({ jobs: registration.jobs }),
  decorator: new BackgroundFlagSchemaDecorator(builder),
  detector: new BackgroundFlagDetector(),
  errorMapper: new NormalizingErrorMapper(new ErrnoErrorNormalizer()),
  parser: new TypeBoxSchemaParser(),
  registration,
  renderer: new BinaryAwareResultRenderer(),
});

/**
 * Creates the invoker components.
 *
 * @param registration The registration input.
 * @param builder The builder input.
 * @param gates The gates input.
 * @returns The resulting value.
 */
const createInvokerComponents = (
  registration: Ro<RegistrationContext>,
  builder: Ro<TypeBoxSchemaBuilder>,
  gates: Ro<RecordingGateFactory>,
): InvokerComponents => {
  const log = new RecordingInvocationLog();
  return {
    calls: log.items,
    gateActions: gates.actions,
    gateCalls: gates.identities,
    invoker: createSpecInvoker(registration, builder),
    jobs: registration.jobs,
    outsideTool: buildDemoTool(
      'demo',
      builder,
      'outside',
      log,
    ),
    tool: buildDemoTool(
      'demo',
      builder,
      'ok',
      log,
    ),
  };
};

/**
 * Creates the invoker fixture.
 *
 * @param fixture The fixture input.
 * @returns The resulting value.
 */
const createInvokerFixture = (fixture: Ro<SandboxFixture>): InvokerFixture => {
  const errors = new ErrnoErrorNormalizer();
  const jobs = new RuntimeJobManagerFactory({ errors, runtime: fixture.runtime }).create({
    dir: path.join(fixture.root, 'jobs'),
  });
  const gates = new RecordingGateFactory();
  const builder = new TypeBoxSchemaBuilder();
  const registration: RegistrationContext = createRegistration(
    fixture,
    jobs,
    gates,
  );
  return {
    ...createInvokerComponents(
      registration,
      builder,
      gates,
    ),
    runtime: fixture.runtime,
    sandbox: fixture.sandbox,
  };
};

/**
 * Creates the context.
 *
 * @returns The resulting value.
 */
const makeContext = (): Ro<ToolExecutionContext> => ({
  agent: 'agent',
  id: 'call',
  messageID: 'message',
  sessionID: 'session',
  signal: new AbortController().signal,
});

/**
 * Handles the with invoker fixture operation.
 *
 * @param run The run input.
 */
const withInvokerFixture = async (
  run: (fixture: Ro<InvokerFixture>, context: Ro<ToolExecutionContext>) => Promise<void>,
): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const services: InvokerFixture = createInvokerFixture(fixture);
    try {
      await run(services, makeContext());
    } finally {
      await services.jobs.dispose();
    }
  });
};

/**
 * Shared execution and invoker fixtures.
 */
export const executionSupport = {
  toolContext: makeContext,
  withInvokerFixture,
};
