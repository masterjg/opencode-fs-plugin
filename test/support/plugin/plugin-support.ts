import type { AgentInfoSource } from '@/core/permissions/agent-info-source.js';
import type { AnyTool } from '@/core/contracts/any-tool.js';
import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import { ConcurrencyLimits } from '@support/concurrency-limits.js';
import type { Disposable } from '@/core/contracts/disposable.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import { MutableSchemaParameterCopier } from '@/core/schema/mutable-schema-parameter-copier.js';
import type { Assert as PermissionAssert } from '@/core/permissions/assert.js';
import type { Factory as PermissionGateFactory } from '@/core/permissions/gate/factory.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { SessionInfoSource } from '@/core/permissions/session-info-source.js';
import type { SetupContext } from '@/plugin/setup-context.js';
import type { EditorHost as ToolEditorHost } from '@/plugin/tool/editor-host.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { TSchema } from '@sinclair/typebox';

const EMPTY_STDOUT_LENGTH = 0;

interface SetupContextOverrides {
  readonly agent?: AgentInfoSource;
  readonly location?: SetupContext['location'];
  readonly options?: SetupContext['options'];
  readonly permission?: PermissionAssert;
  readonly session?: SessionInfoSource;
  readonly tool?: ToolEditorHost;
}

interface RegistrationParts {
  readonly gates: Ro<PermissionGateFactory>;
  readonly jobs: JobManager;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Ro<Sandbox>;
}

const defaultLocation: SetupContext['location'] = {
  directory: '/repo',
  project: { canonical: '/repo' },
};

const defaultOptions: SetupContext['options'] = {};

const defaultPermission: PermissionAssert = {
  assert: async (): Promise<void> => await Promise.resolve(),
};

const unusedToolHost: ToolEditorHost = {
  transform: async (): Promise<Disposable> => {
    await Promise.resolve();
    throw new Error('tool transform is unused');
  },
};

const withDefault = <T>(value: T | undefined, fallback: T): T => {
  if (typeof value === 'undefined') {
    return fallback;
  }
  return value;
};

const agentField = (
  agent: AgentInfoSource | undefined,
): { readonly agent?: AgentInfoSource } => {
  if (typeof agent === 'undefined') {
    return {};
  }
  return { agent };
};

const sessionField = (
  session: SessionInfoSource | undefined,
): { readonly session?: SessionInfoSource } => {
  if (typeof session === 'undefined') {
    return {};
  }
  return { session };
};

const setupContext = (overrides: Ro<SetupContextOverrides> = {}): SetupContext => {
  const agent: AgentInfoSource | undefined = overrides.agent;
  const session: SessionInfoSource | undefined = overrides.session;
  return {
    ...agentField(agent),
    location: withDefault(overrides.location, defaultLocation),
    options: withDefault(overrides.options, defaultOptions),
    permission: withDefault(overrides.permission, defaultPermission),
    ...sessionField(session),
    tool: withDefault(overrides.tool, unusedToolHost),
  };
};

const registration = (parts: Ro<RegistrationParts>): RegistrationContext => ({
  commandEnvFiles: [],
  commandEnvVars: {},
  commandPaths: [],
  concurrency: ConcurrencyLimits.sequential,
  jobs: parts.jobs,
  permissionGates: parts.gates,
  runtime: parts.runtime,
  sandbox: parts.sandbox,
  tasks: new BoundedConcurrencyController(ConcurrencyLimits.sequential),
});

const demoTool = (name: string, toolSchema: Ro<TSchema>): AnyTool => {
  const result: ToolResult = {
    metadata: {},
    stdout: Buffer.alloc(EMPTY_STDOUT_LENGTH),
  };
  return {
    description: `${name} tool.`,
    mutates: false,
    name,
    pipeable: false,
    run: async (): Promise<ToolResult> => await Promise.resolve(result),
    schema: new MutableSchemaParameterCopier().copy(toolSchema),
  };
};

/** Shared plugin setup, registration, and context fixtures. */
export const pluginSupport = {
  demoTool,
  registration,
  setupContext,
};
