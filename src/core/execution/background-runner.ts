import type { BackgroundRequest } from './background-request.js';
import type { BackgroundResult } from './background-result.js';
import type { Ro } from '../support/readonly/ro.js';

/** Starts a background job for a validated tool invocation. */
export interface BackgroundRunner {
  readonly start: (request: Ro<BackgroundRequest>) => Promise<BackgroundResult>;
}
