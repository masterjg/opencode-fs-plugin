
const TARGET_ACTION = 'external_directory';

const REGEX_FLAGS = 'su';

const REGEX_SPECIALS: RegExp = /[.*+?^${}()|[\]\\]/gu;

/**
 * Wildcard action matcher for external-directory permission rules.
 */
export class ExternalActionMatcher {
  private readonly regexFlags: string = REGEX_FLAGS;

  private readonly targetAction: string = TARGET_ACTION;

  /**
   * Handles the wildcard source operation.
   *
   * @param pattern The pattern input.
   * @returns The resulting value.
   */
  private static wildcardSource(pattern: string): string {
    let source: string = '^';
    for (const character of pattern) {
      if (character === '*') {
        source += '.*';
      } else if (character === '?') {
        source += '.';
      } else {
        source += character.replace(REGEX_SPECIALS, '\\$&');
      }
    }
    return `${source}$`;
  }

  /**
   * Handles the matches operation.
   *
   * @param action The action input.
   * @returns The resulting value.
   */
  public matches(action: string): boolean {
    const pattern: RegExp = new RegExp(
      ExternalActionMatcher.wildcardSource(action),
      this.regexFlags,
    );
    return pattern.test(this.targetAction);
  }
}
