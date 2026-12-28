import type { ErrorNormalizer } from './error-normalizer.js';
import type { Ro } from '../readonly/ro.js';

/** Service carrying an injected error normalizer. */
export interface ErrorNormalizerCarrier {
  readonly errors: Ro<ErrorNormalizer>;
}
