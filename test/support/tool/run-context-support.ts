import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import { DisposableJobManager } from '@support/plugin/disposable-job-manager.js';
import { ONE } from '@/core/support/numbers/one.js';
import { RecordingGateFactory } from '@support/execution/recording-gate-factory.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';

interface RunContextParts {
  readonly concurrency?: number;
  readonly jobs?: DisposableJobManager;
  readonly permission?: RecordingPermissionGate;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Ro<Sandbox>;
  readonly signal?: Ro<AbortSignal>;
}

const create = (parts: Ro<RunContextParts>): RunContext => {
  const concurrency: number = parts.concurrency ?? ONE;
  return {
    commandEnvFiles: [],
    commandEnvVars: {},
    commandPaths: [],
    concurrency,
    jobs: parts.jobs ?? new DisposableJobManager(),
    permission: parts.permission ?? new RecordingPermissionGate(),
    permissionGates: new RecordingGateFactory(),
    runtime: parts.runtime,
    sandbox: parts.sandbox,
    signal: parts.signal ?? new AbortController().signal,
    tasks: new BoundedConcurrencyController(concurrency),
    tmpdir: parts.runtime.tmpdir(),
  };
};

/** Shared run-context fixtures for tool tests. */
export const runContextSupport = { create };
