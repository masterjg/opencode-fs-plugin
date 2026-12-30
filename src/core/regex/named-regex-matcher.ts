import { FsError } from '@/core/errors/fs-error.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Executes a regex and normalizes missing or failed matches into FsError.
 */
export class NamedRegexMatcher {
  private readonly groups: Ro<NamedRegexGroups>;

  /**
   * Creates the named regex matcher instance.
   *
   * @param groups The groups input.
   */
  public constructor(groups: Ro<NamedRegexGroups> = new NamedRegexGroups()) {
    this.groups = groups;
  }

  /**
   * Matches the configured value.
   *
   * @param pattern The pattern input.
   * @param value The value input.
   * @param errorMessage The error message input.
   * @returns The resulting value.
   */
  public match(pattern: Ro<RegExp>, value: string, errorMessage: string): Record<string, string> {
    const match: RegExpExecArray | null = pattern.exec(value);
    if (match === null) {
      throw new FsError(errorMessage, 'invalid');
    }
    return this.groups.match(match);
  }
}
