import type { ConcurrencyController } from '../runtime/concurrency/concurrency-controller.js';
import type { EnvFileSource } from '../environment/env-file/env-file-source.js';
import type { JobManager } from '../jobs/job-manager.js';
import type { PermissionGateFactory } from '../permissions/permission-gate-factory.js';
import type { Runtime } from '../runtime/runtime.js';
import type { Sandbox } from '../sandbox/sandbox.js';

/** Plugin-scoped dependencies reused across tool invocations. */
export interface RegistrationContext {
  readonly commandEnvFiles: readonly EnvFileSource[];
  readonly commandEnvVars: Readonly<Record<string, string>>;
  readonly commandPaths: readonly string[];
  readonly concurrency: number;
  readonly jobs: JobManager;
  readonly permissionGates: PermissionGateFactory;
  readonly runtime: Runtime;
  readonly sandbox: Sandbox;
  readonly tasks: ConcurrencyController;
}
