import type { Context as SandboxContext } from './context.js';

/** Write-resolution state shared across recursive symlink steps. */
export interface WriteState extends SandboxContext {
  readonly target: string;
}
