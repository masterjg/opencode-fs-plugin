import { FsError } from '../errors/fs-error.js';
import { NamedRegexGroups } from './named-regex-groups.js';
import type { RegexGroups } from './regex-groups.js';
import type { RegexMatchExtracting } from './regex-match-extracting.js';
import type { Ro } from '../readonly/ro.js';

/** Executes a regex and normalizes missing or failed matches into FsError. */
export class NamedRegexMatcher implements RegexMatchExtracting {
  private readonly groups: Ro<RegexGroups>;

  public constructor(groups: Ro<RegexGroups> = new NamedRegexGroups()) {
    this.groups = groups;
  }

  public match(pattern: Ro<RegExp>, value: string, errorMessage: string): Record<string, string> {
    const match: RegExpExecArray | null = pattern.exec(value);
    if (match === null) {
      throw new FsError(errorMessage, 'invalid');
    }
    return this.groups.match(match);
  }
}
