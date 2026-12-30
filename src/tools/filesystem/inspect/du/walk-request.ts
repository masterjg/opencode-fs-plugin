import type { Options as DuOptions } from '@/tools/filesystem/inspect/du/options.js';

/**
 * Request for measuring usage below one du root.
 */
export interface WalkRequest {
  readonly concurrency: number;
  readonly options: DuOptions;
  readonly root: string;
  readonly rootDev: number;
  readonly seen: Set<string>;
  readonly signal: AbortSignal;
}
