import type { ConcurrencyController } from '../runtime/concurrency/concurrency-controller.js';
import type { EnvFileSource } from '../environment/env-file/env-file-source.js';
import type { JobManager } from '../jobs/job-manager.js';
import type { PermissionGate } from '../permissions/permission-gate.js';
import type { PermissionGateFactory } from '../permissions/permission-gate-factory.js';
import type { Runtime } from '../runtime/runtime.js';
import type { Sandbox } from '../sandbox/sandbox.js';

/** Immutable per-call dependencies and request state for a tool run. */
export interface RunContext {
  readonly commandEnvFiles: readonly EnvFileSource[];
  readonly commandEnvVars: Readonly<Record<string, string>>;
  readonly commandPaths: readonly string[];
  readonly concurrency: number;
  readonly jobs: JobManager;
  readonly permission: PermissionGate;
  readonly permissionGates: PermissionGateFactory;
  readonly runtime: Runtime;
  readonly sandbox: Sandbox;
  readonly signal: AbortSignal;
  readonly tasks: ConcurrencyController;
  readonly tmpdir: string;
}
