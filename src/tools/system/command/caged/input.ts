import type { ApprovedPath } from '../approval/approved-path.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { Decider as NetworkDecider } from '../network/decider.js';
import type { PathDecider } from '../approval/path-decider.js';
import type { ResolvedExecutable } from '../execution/resolved-executable.js';

/** Complete caged child launch input for one network mode attempt. */
export interface Input {
  readonly allowed: readonly ApprovedPath[];
  readonly args: readonly string[];
  readonly command: string;
  readonly commandPaths: readonly string[];
  readonly cwd: string;
  readonly envVars: Readonly<Record<string, string>>;
  readonly executable: ResolvedExecutable;
  readonly externalGlobs: readonly string[];
  readonly externalRoots: readonly string[];
  readonly fileEnvVars: Readonly<Record<string, string>>;
  readonly input: Buf | undefined;
  readonly network?: NetworkDecider;
  readonly pathDecider?: PathDecider;
  readonly tempDir: string;
  readonly timeoutMs: number;
}
