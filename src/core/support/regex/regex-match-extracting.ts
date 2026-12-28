import type { Ro } from '../readonly/ro.js';

/** Extracts named capture groups from a regular expression match. */
export interface RegexMatchExtracting {
  readonly match: (
    pattern: Ro<RegExp>,
    value: string,
    errorMessage: string,
  ) => Record<string, string>;
}
