import { ErrnoErrorNormalizer } from './errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from './normalizer.js';
import type { Ro } from '../readonly/ro.js';

/** Base class for services that normalize failures through one shared normalizer. */
export abstract class NormalizingService {
  public readonly errors: Ro<ErrorNormalizer>;

  /** Stores the shared error normalizer for subclass services. */
  public constructor(errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer()) {
    this.errors = errors;
  }
}
