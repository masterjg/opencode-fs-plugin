import type { Executable } from './executable.js';
import type { NetworkApprovals } from './network-approvals.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Validated command, resolved paths, environment, and cleanup directory. */
export interface PreparedCommand {
  readonly args: readonly string[];
  readonly command: string;
  readonly commandPaths: readonly string[];
  readonly cwd: string;
  readonly envVars: Readonly<Record<string, string>>;
  readonly executable: Executable;
  readonly externalRoots: readonly string[];
  readonly fileEnvVars: Readonly<Record<string, string>>;
  readonly network: Ro<NetworkApprovals>;
  readonly tempDir: string;
}
