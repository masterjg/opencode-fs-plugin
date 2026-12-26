import type { RegexGroups } from './regex-groups.js';
import type { Ro } from '../readonly/ro.js';
import { ZERO } from '../numbers/zero.js';

const EMPTY_GROUPS: Record<string, string> = {};

/** Named capture-group accessor copied from regular-expression matches. */
export class NamedRegexGroups implements RegexGroups {
  private readonly emptyGroups: Record<string, string> = EMPTY_GROUPS;

  private readonly zero: number = ZERO;

  public match(match: Ro<Pick<RegExpExecArray, 'groups'>>): Record<string, string> {
    return { ...match.groups ?? this.emptyGroups };
  }

  public text(groups: Ro<Record<string, string>>, name: string, fallback: string): string {
    if (Object.keys(groups).length === this.zero) {
      return fallback;
    }
    return groups[name] ?? fallback;
  }
}
