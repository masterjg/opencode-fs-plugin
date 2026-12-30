import type { ProcessInfo } from '@/core/process/process-info.js';

/**
 * Process row enriched with the owning user name.
 */
export interface Row extends ProcessInfo {
  readonly user: string;
}
