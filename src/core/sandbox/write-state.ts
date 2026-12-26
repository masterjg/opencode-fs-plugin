import type { SandboxContext } from './sandbox-context.js';

/** Write-resolution state shared across recursive symlink steps. */
export interface WriteState extends SandboxContext {
  readonly target: string;
}
