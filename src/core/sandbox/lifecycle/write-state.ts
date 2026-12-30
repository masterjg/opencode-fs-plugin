import type { Context as SandboxContext } from '@/core/sandbox/lifecycle/context.js';

/**
 * Write-resolution state shared across recursive symlink steps.
 */
export interface WriteState extends SandboxContext {
  readonly target: string;
}
