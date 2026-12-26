import type { TruthChecker } from './truth-checker.js';

const BOOLEAN_CAST: (value: unknown) => boolean = Boolean;

/** Default truthiness checker backed by Boolean coercion. */
export class DefaultTruthChecker implements TruthChecker {
  private readonly booleanCast: (value: unknown) => boolean = BOOLEAN_CAST;

  public check(value: unknown): boolean {
    return this.booleanCast(value);
  }
}
