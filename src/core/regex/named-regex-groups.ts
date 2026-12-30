import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Ro } from '@/core/readonly/ro.js';

const EMPTY_GROUPS: Record<string, string> = {};

/**
 * Named capture-group accessor copied from regular-expression matches.
 */
export class NamedRegexGroups {
  private readonly emptyGroupCount: number = CollectionSizes.empty;

  private readonly emptyGroups: Record<string, string> = EMPTY_GROUPS;

  /**
   * Matches the configured value.
   *
   * @param match The match input.
   * @returns The resulting value.
   */
  public match(match: Ro<Pick<RegExpExecArray, 'groups'>>): Record<string, string> {
    return { ...match.groups ?? this.emptyGroups };
  }

  /**
   * Handles the text operation.
   *
   * @param groups The groups input.
   * @param name The name input.
   * @param fallback The fallback input.
   * @returns The resulting value.
   */
  public text(groups: Ro<Record<string, string>>, name: string, fallback: string): string {
    if (Object.keys(groups).length === this.emptyGroupCount) {
      return fallback;
    }
    return groups[name] ?? fallback;
  }
}
