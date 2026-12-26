import type { ExternalActionMatcher } from './external-action-matcher.js';

const TARGET_ACTION = 'external_directory';
const REGEX_FLAGS = 'su';
const REGEX_SPECIALS: RegExp = /[.*+?^${}()|[\]\\]/gu;

/** Wildcard action matcher for external-directory permission rules. */
export class WildcardExternalActionMatcher implements ExternalActionMatcher {
  private readonly regexFlags: string = REGEX_FLAGS;

  private readonly targetAction: string = TARGET_ACTION;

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

  public matches(action: string): boolean {
    const pattern: RegExp = new RegExp(
      WildcardExternalActionMatcher.wildcardSource(action),
      this.regexFlags,
    );
    return pattern.test(this.targetAction);
  }
}
