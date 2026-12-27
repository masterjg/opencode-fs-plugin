import type { ProcessInfo } from './process-info.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Lists live processes from /proc with bounded concurrency. */
export interface ProcessLister {
  readonly list: (concurrency: number, signal?: Ro<AbortSignal>) => Promise<ProcessInfo[]>;
}
