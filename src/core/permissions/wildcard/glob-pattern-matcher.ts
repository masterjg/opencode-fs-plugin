const REGEX_FLAGS = 'su';

const REGEX_SPECIALS: RegExp = /[.*+?^${}()|[\]\\]/gu;

/**
 * Matches glob patterns with `*` and `?` wildcards against values.
 */
export class GlobPatternMatcher {
  private readonly regexFlags: string = REGEX_FLAGS;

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
   * @param pattern The pattern input.
   * @param value The value input.
   * @returns True when the pattern matches the value.
   */
  public matches(pattern: string, value: string): boolean {
    const regex: RegExp = new RegExp(
      GlobPatternMatcher.wildcardSource(pattern),
      this.regexFlags,
    );
    return regex.test(value);
  }
}
