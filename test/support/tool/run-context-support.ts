import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import type { CommandContextOptions } from '@support/tool/command-context-options.js';
import { ConcurrencyLimits } from '@support/concurrency-limits.js';
import { DisposableJobManager } from '@support/plugin/disposable-job-manager.js';
import type { PendingAsks } from '@/core/contracts/pending-asks.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import { RecordingGateFactory } from '@support/execution/recording-gate-factory.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';

interface FixtureParts {
  readonly concurrency?: number;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Ro<Sandbox>;
  readonly signal?: Ro<AbortSignal>;
}

interface RunContextParts extends CommandContextOptions {
  readonly jobs?: DisposableJobManager;
  readonly pendingAsks?: Ro<PendingAsks>;
  readonly permission?: PermissionGate;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Ro<Sandbox>;
  readonly signal?: Ro<AbortSignal>;
}

/**
 * Handles the pick operation.
 *
 * @param value The value input.
 * @param fallback The fallback input.
 * @returns The resulting value.
 */
const pick = <T>(value: T | undefined, fallback: T): T => value ?? fallback;

/**
 * Creates the configured value.
 *
 * @param parts The parts input.
 * @returns The resulting value.
 */
const create = (parts: Ro<RunContextParts>): RunContext => {
  const concurrency: number = pick(parts.concurrency, ConcurrencyLimits.sequential);
  const permission: PermissionGate = pick(parts.permission, new RecordingPermissionGate());
  return {
    commandEnvFiles: pick(parts.commandEnvFiles, []),
    commandEnvVars: pick(parts.commandEnvVars, {}),
    commandPaths: pick(parts.commandPaths, []),
    concurrency,
    jobs: pick(parts.jobs, new DisposableJobManager()),
    ...typeof parts.pendingAsks === 'undefined' ? {} : { pendingAsks: parts.pendingAsks },
    permission,

    /**
     * Handles the permission for operation.
     *
     * @returns The resulting value.
     */
    permissionFor: (): PermissionGate => permission,
    permissionGates: new RecordingGateFactory(),
    runtime: parts.runtime,
    sandbox: parts.sandbox,
    signal: pick(parts.signal, new AbortController().signal),
    tasks: new BoundedConcurrencyController(concurrency),
    tmpdir: parts.runtime.tmpdir(),
  };
};

interface AbortableContextParts {
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Ro<Sandbox>;
}

/**
 * Handles the aborted operation.
 *
 * @param parts The parts input.
 * @returns The resulting value.
 */
const aborted = (parts: Ro<AbortableContextParts>): RunContext => {
  const controller = new AbortController();
  controller.abort();
  return create({
    runtime: parts.runtime,
    sandbox: parts.sandbox,
    signal: controller.signal,
  });
};

/**
 * Handles the fixture operation.
 *
 * @param parts The parts input.
 * @returns The resulting value.
 */
const fixture = (
  parts: Ro<FixtureParts>,
): { readonly ctx: RunContext; readonly permission: RecordingPermissionGate } => {
  const permission: RecordingPermissionGate = new RecordingPermissionGate();
  return {
    ctx: create({
      permission,
      runtime: parts.runtime,
      sandbox: parts.sandbox,
      ...typeof parts.concurrency === 'undefined' ? {} : { concurrency: parts.concurrency },
      ...typeof parts.signal === 'undefined' ? {} : { signal: parts.signal },
    }),
    permission,
  };
};

/**
 * Handles the fixture with runtime operation.
 *
 * @param base The base input.
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
const fixtureWithRuntime = (
  base: Readonly<{ readonly runtime: Ro<Runtime>; readonly sandbox: Ro<Sandbox> }>,
  runtime: Ro<Runtime>,
): { readonly ctx: RunContext; readonly permission: RecordingPermissionGate } => fixture({
  runtime,
  sandbox: base.sandbox,
});

/**
 * Shared run-context fixtures for tool tests.
 */
export const runContextSupport = {
  aborted,
  create,
  fixture,
  fixtureWithRuntime,
};
