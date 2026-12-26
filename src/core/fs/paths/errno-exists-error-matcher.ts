import type { ErrorNormalizer } from '../../support/errors/error-normalizer.js';
import type { ExistsErrorMatcher } from './exists-error-matcher.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Matches EEXIST errors through an injected error normalizer. */
export class ErrnoExistsErrorMatcher implements ExistsErrorMatcher {
  private readonly errors: Ro<ErrorNormalizer>;

  public constructor(errors: Ro<ErrorNormalizer>) {
    this.errors = errors;
  }

  public matches(error: unknown): boolean {
    return this.errors.code(error) === 'EEXIST';
  }
}
