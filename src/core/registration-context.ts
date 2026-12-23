import type { EnvFileSource } from './env-file.js';
import type { JobManager } from './jobs.js';
import type {
  PermissionAssert,
} from './permissions.js';
import type { Sandbox } from './sandbox.js';

/** Everything a tool registration needs from the plugin setup. */
export interface RegistrationContext {
  readonly assertPermission: PermissionAssert;
  readonly commandEnvFiles: readonly EnvFileSource[];
  readonly commandEnvVars: Record<string, string>;
  readonly commandPaths: readonly string[];
  readonly concurrency: number;
  readonly jobs: JobManager;
  readonly sandbox: Sandbox;
}
