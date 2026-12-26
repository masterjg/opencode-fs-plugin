import type {
  PermissionAssert,
  PermissionContext,
  PermissionRule,
} from './permissions.js';
import type { EnvFileSource } from './env-file.js';
import type { JobManager } from './jobs.js';
import type { Sandbox } from './sandbox.js';

export interface RegistrationContext {
  readonly assertPermission: PermissionAssert;
  readonly commandEnvFiles: readonly EnvFileSource[];
  readonly commandEnvVars: Record<string, string>;
  readonly commandPaths: readonly string[];
  readonly concurrency: number;
  readonly jobs: JobManager;
  readonly permissionRules: (identity: PermissionContext) => Promise<readonly PermissionRule[]>;
  readonly sandbox: Sandbox;
}
