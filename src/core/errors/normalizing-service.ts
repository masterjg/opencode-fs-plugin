import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Base class for services that normalize failures through one shared normalizer.
 */
export abstract class NormalizingService {
  public readonly errors: Ro<ErrorNormalizer>;

  /**
   * Stores the shared error normalizer for subclass services.
   *
   * @param errors The errors input.
   */
  public constructor(errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer()) {
    this.errors = errors;
  }
}
