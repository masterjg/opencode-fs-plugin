import type { Ro } from '../../support/readonly/ro.js';

/** Rejects aborted operation signals before filesystem work starts. */
export interface SignalChecking {
  readonly check: (signal: Ro<AbortSignal> | undefined) => void;
}
