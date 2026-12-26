import type { RenderedResult } from '../contracts/rendered-result.js';
import type { Ro } from '../support/readonly/ro.js';

/** Truncates rendered background results to the configured retention limit. */
export interface JobResultBounder {
  readonly bound: (result: Ro<RenderedResult>) => RenderedResult;
}
