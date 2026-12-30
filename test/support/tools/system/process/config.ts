import type { Seed as ProcSeed } from '@support/tools/system/process/seed.js';

/**
 * Synthetic /proc and /etc/passwd fixture configuration.
 */
export interface Config {
  readonly entries?: readonly string[];
  readonly failPasswd?: boolean;
  readonly passwd?: string;
  readonly processes: readonly ProcSeed[];
}
