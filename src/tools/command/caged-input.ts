import type { ApprovedPath } from './approved-path.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { Executable } from './executable.js';
import type { NetworkDecider } from './network-decider.js';

/** Complete caged child launch input for one network mode attempt. */
export interface CagedInput {
  readonly allowed: readonly ApprovedPath[];
  readonly args: readonly string[];
  readonly command: string;
  readonly commandPaths: readonly string[];
  readonly cwd: string;
  readonly envVars: Readonly<Record<string, string>>;
  readonly executable: Executable;
  readonly externalRoots: readonly string[];
  readonly fileEnvVars: Readonly<Record<string, string>>;
  readonly input: Buf | undefined;
  readonly network?: NetworkDecider;
  readonly tempDir: string;
  readonly timeoutMs: number;
}
