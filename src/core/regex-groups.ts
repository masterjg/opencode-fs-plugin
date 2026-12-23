import type { DeepReadonly } from './readonly.js';

/**
 * Returns the named capture groups of a successful regular expression match.
 *
 * @param match - Successful regular expression match.
 * @returns The named groups, or an empty record when the pattern has none.
 */
export const matchGroups = function matchGroups(
  match: DeepReadonly<Pick<RegExpExecArray, 'groups'>>,
): DeepReadonly<Record<string, string>> {
  return match.groups ?? {};
};

/**
 * Reads one named regular expression group with an explicit fallback.
 *
 * @param groups - Named capture groups.
 * @param name - Group name.
 * @param fallback - Value returned when the group is missing.
 * @returns The group text, or the fallback.
 */
export const groupText = function groupText(
  groups: DeepReadonly<Record<string, string>>,
  name: string,
  fallback: string,
): string {
  return groups[name] ?? fallback;
};
