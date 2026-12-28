import { ErrnoErrorNormalizer } from './errno-error-normalizer.js';
import type { ErrorNormalizer } from './error-normalizer.js';
import type { ErrorNormalizerCarrier } from './error-normalizer-carrier.js';
import type { Ro } from '../readonly/ro.js';

/** Base class for services that normalize failures through one shared normalizer. */
export abstract class ErrorNormalizingService implements ErrorNormalizerCarrier {
  public readonly errors: Ro<ErrorNormalizer>;

  /** Stores the shared error normalizer for subclass services. */
  public constructor(errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer()) {
    this.errors = errors;
  }
}
