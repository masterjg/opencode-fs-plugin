import type { ProcessInfo } from './process-info.js';

/** Reads and parses one process from /proc. */
export interface ProcessReader {
  readonly read: (pid: number) => Promise<ProcessInfo | undefined>;
}
