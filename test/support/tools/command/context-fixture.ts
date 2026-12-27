import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import { CanonicalSandboxFactory } from '@/core/sandbox/canonical-sandbox-factory.js';
import { DisposableJobManager } from '@support/plugin/disposable-job-manager.js';
import type { EnvFileSource } from '@/core/environment/env-file/env-file-source.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { PermissionGate } from '@/core/permissions/permission-gate.js';
import type { PermissionRules } from '@/core/permissions/permission-rules.js';
import { RecordingGateFactory } from '@support/execution/recording-gate-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

class CommandGate implements PermissionGate {
  public readonly requests: (readonly Ro<PermissionEntry>[])[] = [];

  public readonly trusted: (readonly string[])[] = [];

  private readonly ruleList: PermissionRules;

  public constructor(rules: PermissionRules = []) {
    this.ruleList = rules;
  }

  public async assert(entries: Ro<readonly PermissionEntry[]>): Promise<void> {
    await Promise.resolve();
    this.requests.push(entries.map((entry: Ro<PermissionEntry>): PermissionEntry => ({ ...entry })));
  }

  public async assertExternal(entries: Ro<readonly PermissionEntry[]>): Promise<void> {
    await this.assert(entries);
  }

  public async assertTrusted(resources: readonly string[]): Promise<void> {
    await Promise.resolve();
    this.trusted.push([...resources]);
  }

  public async rules(): Promise<PermissionRules> {
    await Promise.resolve();
    return this.ruleList;
  }
}

interface ContextOptions {
  readonly commandEnvFiles?: readonly EnvFileSource[];
  readonly commandEnvVars?: Readonly<Record<string, string>>;
  readonly commandPaths?: readonly string[];
  readonly concurrency?: number;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly permission?: PermissionGate;
  readonly signal?: Ro<AbortSignal>;
}

interface ContextFixture {
  readonly ctx: RunContext;
  readonly gate: Ro<CommandGate>;
  readonly root: string;
  readonly runtime: Ro<TestRuntime>;
  readonly sandbox: Sandbox;
}

interface ContextParts {
  readonly gate: CommandGate;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Sandbox;
}

const makeContext = (parts: Ro<ContextParts>, options: Ro<ContextOptions>): RunContext => {
  const concurrency: number = options.concurrency ?? ONE;
  const permission: PermissionGate = options.permission ?? parts.gate;
  return {
    commandEnvFiles: options.commandEnvFiles ?? [],
    commandEnvVars: options.commandEnvVars ?? {},
    commandPaths: options.commandPaths ?? [],
    concurrency,
    jobs: new DisposableJobManager(),
    permission,
    permissionGates: new RecordingGateFactory(),
    runtime: parts.runtime,
    sandbox: parts.sandbox,
    signal: options.signal ?? new AbortController().signal,
    tasks: new BoundedConcurrencyController(concurrency),
    tmpdir: parts.runtime.tmpdir(),
  };
};

const permissionGate = (rules: PermissionRules = []): CommandGate => new CommandGate(rules);

const withContext = async (
  run: (fixture: Ro<ContextFixture>) => Promise<void>,
  options: Ro<ContextOptions> = {},
): Promise<void> => {
  await withTestRuntime(async (runtime: Ro<TestRuntime>): Promise<void> => {
    const root: string = await runtime.createTempRoot('fs-command-');
    const sandbox: Sandbox = await new CanonicalSandboxFactory(
      runtime,
      new ErrnoErrorNormalizer(),
    ).create(root);
    const commandGate: CommandGate = new CommandGate();
    const ctx: RunContext = makeContext(
      {
        gate: commandGate,
        runtime,
        sandbox,
      },
      options,
    );
    await run({
      ctx,
      gate: commandGate,
      root,
      runtime,
      sandbox,
    });
  }, options.env ?? {});
};

/** Shared command run-context and permission-gate fixtures. */
export const contextFixture = {
  gate: permissionGate,
  withContext,
};
