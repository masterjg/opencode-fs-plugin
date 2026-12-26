import { FsError } from '../errors/fs-error.js';
import { matchGroups } from '../regex/match-groups.js';
import type { Ro } from '../readonly/ro.js';

/** Executes a size pattern, returning its capture groups or throwing on mismatch. */
export const parseSizeMatch = function parseSizeMatch(value: string, pattern: Ro<RegExp>): Record<string, string> {
  const match: RegExpExecArray | null = pattern.exec(value);
  if (match === null) {
    throw new FsError(`Invalid size: ${value}`, 'invalid');
  }
  return matchGroups(match);
};
