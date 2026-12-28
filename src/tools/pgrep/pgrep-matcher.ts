import type { PgrepMatchOptions } from '@/tools/pgrep/pgrep-match-options.js';
import type { ProcessInfo } from '@/tools/shared/process/process-info.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Selects processes matching pgrep filters and ordering flags. */
export interface PgrepMatcher {
  readonly match: (rows: readonly ProcessInfo[], options: Ro<PgrepMatchOptions>) => ProcessInfo[];
}
