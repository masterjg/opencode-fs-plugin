import type { Ro } from '@/core/support/readonly/ro.js';

/** Reports whether an abort signal is terminated. */
export interface AbortDetector {
  readonly isAborted: (signal: Ro<AbortSignal>) => boolean;
}
