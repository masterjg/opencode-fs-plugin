import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';

/**
 * Immediate response returned when a tool starts in the background.
 */
export interface BackgroundResult {
  readonly rendered: RenderedResult;
  readonly status: JobStatus;
}
