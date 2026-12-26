import type { RenderedResult } from '../contracts/rendered-result.js';
import type { Ro } from '../support/readonly/ro.js';

/** Request to run a validated tool invocation as a background job. */
export interface BackgroundRequest {
  readonly owner: string;
  readonly run: (signal: Ro<AbortSignal>) => Promise<RenderedResult>;
  readonly tool: string;
}
