import type { ProcessInfo } from '@/tools/shared/process/process-info.js';

/** Process row enriched with the owning user name. */
export interface PsRow extends ProcessInfo {
  readonly user: string;
}
