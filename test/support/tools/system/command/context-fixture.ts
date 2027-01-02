import { CanonicalSandboxFactory } from '@/core/sandbox/lifecycle/canonical-sandbox-factory.js';
import type { CommandContextOptions } from '@support/tool/command-context-options.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { PendingAsks } from '@/core/contracts/pending-asks.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Rules as PermissionRules } from '@/core/permissions/rule/rules.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

/**
 * Represents the command gate component.
 */
class CommandGate extends RecordingPermissionGate {
  private readonly ruleList: PermissionRules;

  /**
   * Creates the command gate instance.
   *
   * @param rules The rules input.
   */
  public constructor(rules: PermissionRules = []) {
    super();
    this.ruleList = rules;
  }

  /**
   * Handles the rules operation.
   *
   * @returns The resulting value.
   */
  public override async rules(): Promise<PermissionRules> {
    await Promise.resolve();
    return this.ruleList;
  }
}

interface ContextOptions extends CommandContextOptions {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly pendingAsks?: Ro<PendingAsks>;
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
  readonly runtime: Ro<TestRuntime>;
  readonly sandbox: Sandbox;
}

/**
 * Handles the pending asks part operation.
 *
 * @param options The options input.
 * @returns The resulting value.
 */
const pendingAsksPart = (
  options: Ro<ContextOptions>,
): { readonly pendingAsks?: Ro<PendingAsks> } => {
  if (typeof options.pendingAsks === 'undefined') {
    return {};
  }
  return { pendingAsks: options.pendingAsks };
};

/**
 * Creates the context.
 *
 * @param parts The parts input.
 * @param options The options input.
 * @returns The resulting value.
 */
const makeContext = (parts: Ro<ContextParts>, options: Ro<ContextOptions>): RunContext => runContextSupport.create({
  ...typeof options.commandEnvFiles === 'undefined' ? {} : { commandEnvFiles: options.commandEnvFiles },
  ...typeof options.commandEnvVars === 'undefined' ? {} : { commandEnvVars: options.commandEnvVars },
  ...typeof options.commandPaths === 'undefined' ? {} : { commandPaths: options.commandPaths },
  ...typeof options.concurrency === 'undefined' ? {} : { concurrency: options.concurrency },
  ...pendingAsksPart(options),
  permission: options.permission ?? parts.gate,
  runtime: parts.runtime,
  sandbox: parts.sandbox,
  ...typeof options.signal === 'undefined' ? {} : { signal: options.signal },
});

/**
 * Handles the permission gate operation.
 *
 * @param rules The rules input.
 * @returns The resulting value.
 */
const permissionGate = (rules: PermissionRules = []): CommandGate => new CommandGate(rules);

/**
 * Handles the with context operation.
 *
 * @param run The run input.
 * @param options The options input.
 */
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

/**
 * Shared command run-context and permission-gate fixtures.
 */
export const contextFixture = {
  gate: permissionGate,
  withContext,
};
