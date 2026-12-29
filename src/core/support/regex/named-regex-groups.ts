import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { Ro } from '../readonly/ro.js';

const EMPTY_GROUPS: Record<string, string> = {};

/** Named capture-group accessor copied from regular-expression matches. */
export class NamedRegexGroups {
  private readonly emptyGroupCount: number = CollectionSizes.empty;

  private readonly emptyGroups: Record<string, string> = EMPTY_GROUPS;

  public match(match: Ro<Pick<RegExpExecArray, 'groups'>>): Record<string, string> {
    return { ...match.groups ?? this.emptyGroups };
  }

  public text(groups: Ro<Record<string, string>>, name: string, fallback: string): string {
    if (Object.keys(groups).length === this.emptyGroupCount) {
      return fallback;
    }
    return groups[name] ?? fallback;
  }
}
