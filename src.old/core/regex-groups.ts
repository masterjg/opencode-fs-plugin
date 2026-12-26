import type { Ro } from './readonly.js';

export const matchGroups = function matchGroups(
  match: Ro<Pick<RegExpExecArray, 'groups'>>,
): Ro<Record<string, string>> {
  return match.groups ?? {};
};
export const groupText = function groupText(
  groups: Ro<Record<string, string>>,
  name: string,
  fallback: string,
): string {
  return groups[name] ?? fallback;
};
