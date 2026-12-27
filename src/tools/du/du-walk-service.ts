import type { DuUsage } from '@/tools/du/du-usage.js';
import type { DuWalkRequest } from '@/tools/du/du-walk-request.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Computes hard-link-aware usage and walks a du root tree. */
export interface DuWalkService {
  readonly usage: (stats: Ro<Stats>, seen: Ro<Set<string>>) => number;
  readonly walk: (request: Ro<DuWalkRequest>) => Promise<DuUsage>;
}
