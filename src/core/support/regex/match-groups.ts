import type { Ro } from '../readonly/ro.js';

/** Returns named regular expression capture groups or an empty record. */
export const matchGroups = (match: Ro<Pick<RegExpExecArray, 'groups'>>): Record<string, string> => ({
  ...match.groups ?? {},
});
