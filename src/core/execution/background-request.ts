import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Request to run a validated tool invocation as a background job.
 */
export interface BackgroundRequest {
  readonly owner: string;
  readonly run: (signal: Ro<AbortSignal>) => Promise<RenderedResult>;
  readonly tool: string;
}
