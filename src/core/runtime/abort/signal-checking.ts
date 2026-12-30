import type { Ro } from '@/core/readonly/ro.js';

/**
 * Rejects aborted operation signals before filesystem work starts.
 */
export interface SignalChecking {
  readonly check: (signal: Ro<AbortSignal> | undefined) => void;
}
