import type { ProcSeed } from './proc-seed.js';

/** Synthetic /proc and /etc/passwd fixture configuration. */
export interface ProcConfig {
  readonly entries?: readonly string[];
  readonly failPasswd?: boolean;
  readonly passwd?: string;
  readonly processes: readonly ProcSeed[];
}
