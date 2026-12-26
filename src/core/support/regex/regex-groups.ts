import type { Ro } from '../readonly/ro.js';

/** Named capture-group helpers for regular-expression matches. */
export interface RegexGroups {
  readonly match: (match: Ro<Pick<RegExpExecArray, 'groups'>>) => Record<string, string>;
  readonly text: (
    groups: Ro<Record<string, string>>,
    name: string,
    fallback: string,
  ) => string;
}
