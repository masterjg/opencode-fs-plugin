import type { Status as JobStatus } from '../jobs/persistence/status.js';
import type { RenderedResult } from '../contracts/rendered-result.js';

/** Immediate response returned when a tool starts in the background. */
export interface BackgroundResult {
  readonly rendered: RenderedResult;
  readonly status: JobStatus;
}
