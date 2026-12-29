import type { Status as JobStatus } from '../persistence/status.js';
import type { RenderedResult } from '../../contracts/rendered-result.js';

/** Result of waiting for a background job. */
export interface Wait {
  readonly result?: RenderedResult;
  readonly status: JobStatus;
  readonly timedOut: boolean;
}
