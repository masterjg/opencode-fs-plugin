import type { Controller as ConcurrencyController } from '@/core/runtime/concurrency/controller.js';
import type { Source as EnvFileSource } from '@/core/environment/env-file/source.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Factory as PermissionGateFactory } from '@/core/permissions/gate/factory.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';

/**
 * Plugin-scoped dependencies reused across tool invocations.
 */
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
