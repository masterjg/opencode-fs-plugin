import type { Ro } from '../readonly/ro.js';

/** Reads a named capture group or returns the supplied fallback. */
export const groupText = (
  groups: Ro<Record<string, string>>,
  name: string,
  fallback: string,
): string => groups[name] ?? fallback;

