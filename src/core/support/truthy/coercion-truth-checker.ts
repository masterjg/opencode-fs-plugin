import type { TruthChecker } from './truth-checker.js';

const BOOLEAN_CAST: (value: unknown) => boolean = Boolean;

/** Truthiness checker backed by JavaScript Boolean coercion. */
export class CoercionTruthChecker implements TruthChecker {
  private readonly booleanCast: (value: unknown) => boolean = BOOLEAN_CAST;

  public check(value: unknown): boolean {
    return this.booleanCast(value);
  }
}
