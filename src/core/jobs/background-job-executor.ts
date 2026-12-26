import type { RenderedResult } from '../contracts/rendered-result.js';
import type { Ro } from '../support/readonly/ro.js';

/** Executes one background job body and returns its bounded result. */
export interface BackgroundJobExecutor {
  readonly execute: (
    run: (jobSignal: Ro<AbortSignal>) => Promise<RenderedResult>,
    signal: Ro<AbortSignal>,
  ) => Promise<RenderedResult>;
}
