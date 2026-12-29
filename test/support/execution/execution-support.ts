import * as path from 'node:path';
import { FlagDetector as BackgroundFlagDetector } from '@/core/execution/background/flag-detector.js';
import {
  FlagSchemaDecorator as BackgroundFlagSchemaDecorator,
} from '@/core/execution/background/flag-schema-decorator.js';
import { BinaryAwareResultRenderer } from '@/core/execution/binary-aware-result-renderer.js';
import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import { ConcurrencyLimits } from '@support/concurrency-limits.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { InvokerFixture } from './invoker-fixture.js';
import { JobBackgroundRunner } from '@/core/execution/background/job-background-runner.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import { MutableSchemaParameterCopier } from '@/core/schema/mutable-schema-parameter-copier.js';
import { NormalizingErrorMapper } from '@/core/execution/normalizing-error-mapper.js';
import type { Factory as PermissionGateFactory } from '@/core/permissions/gate/factory.js';
import { RecordingGateFactory } from '@support/execution/recording-gate-factory.js';
import { RecordingInvocationLog } from '@support/execution/recording-invocation-log.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { JobManagerFactory as RuntimeJobManagerFactory } from '@/core/jobs/runtime/job-manager-factory.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { SpecToolInvoker } from '@/core/execution/spec-tool-invoker.js';
import type { ExecutionContext as ToolExecutionContext } from '@/core/contracts/tool/execution-context.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';

interface DemoInput {
  readonly value?: string;
}

interface SandboxFixture {
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Sandbox;
}

type InvokerComponents = Omit<InvokerFixture, 'runtime' | 'sandbox'>;

const buildDemoTool = (
  name: string,
  builder: Ro<TypeBoxSchemaBuilder>,
  outcome: 'ok' | 'outside',
  log: Ro<RecordingInvocationLog>,
): ToolSpec<DemoInput> => ({
  description: 'Demo tool.',
  mutates: false,
  name,
  pipeable: false,
  run: async (ctx: Ro<RunContext>, input: Ro<DemoInput>): Promise<ToolResult> => {
    await Promise.resolve();
    log.add({ input: { ...input }, tmpdir: ctx.tmpdir });
    if (outcome === 'outside') {
      throw new FsError('outside failure', 'outside');
    }
    return {
      metadata: { echoed: true },
      stdout: Buffer.from(input.value ?? 'ok'),
    };
  },
  schema: new MutableSchemaParameterCopier().copy(builder.object({
    value: builder.optional(builder.string()),
  }, { additionalProperties: false })),
});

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

const makeContext = (): Ro<ToolExecutionContext> => ({
  agent: 'agent',
  id: 'call',
  messageID: 'message',
  sessionID: 'session',
  signal: new AbortController().signal,
});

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

/** Shared execution and invoker fixtures. */
export const executionSupport = {
  toolContext: makeContext,
  withInvokerFixture,
};
