import type { ConcurrencyController } from '../runtime/concurrency/controller.js';
import type { EnvFileSource } from '../environment/env-file/source.js';
import type { JobManager } from '../jobs/manager/manager.js';
import type { PermissionGateFactory } from '../permissions/gate/factory.js';
import type { Runtime } from '../runtime/runtime.js';
import type { Sandbox } from '../sandbox/lifecycle/sandbox.js';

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
