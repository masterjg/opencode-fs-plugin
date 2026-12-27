import type { Ro } from '@/core/support/readonly/ro.js';

/** Fails when a command signal has already been aborted. */
export interface AbortAsserter {
  readonly assert: (signal: Ro<AbortSignal>) => void;
}
