import { GlobPatternMatcher } from '@/core/permissions/wildcard/glob-pattern-matcher.js';

const TARGET_ACTION = 'external_directory';

/**
 * Wildcard action matcher for external-directory permission rules.
 */
export class ExternalActionMatcher {
  private readonly globMatcher: GlobPatternMatcher = new GlobPatternMatcher();

  private readonly targetAction: string = TARGET_ACTION;

  /**
   * Handles the matches operation.
   *
   * @param action The action input.
   * @returns The resulting value.
   */
  public matches(action: string): boolean {
    return this.globMatcher.matches(action, this.targetAction);
  }
}
