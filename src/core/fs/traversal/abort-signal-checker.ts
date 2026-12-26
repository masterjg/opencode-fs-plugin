import type { Ro } from '../../support/readonly/ro.js';

/** Rejects aborted operation signals before filesystem work starts. */
export interface AbortSignalChecker {
  readonly check: (signal: Ro<AbortSignal> | undefined) => void;
}
