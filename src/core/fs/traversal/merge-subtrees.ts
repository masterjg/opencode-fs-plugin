import { ONE } from '../../support/numbers/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { WalkEntry } from './walk-entry.js';
import { ZERO } from '../../support/numbers/zero.js';

/** Merges resolved directory entries with their recursively collected subtrees in order. */
export const mergeSubtrees = function mergeSubtrees(
  resolved: Ro<readonly (WalkEntry | undefined)[]>,
  subtrees: Ro<readonly (WalkEntry[] | undefined)[]>,
): WalkEntry[] {
  const output: WalkEntry[] = [];
  for (let index = ZERO; index < resolved.length; index += ONE) {
    const entry: WalkEntry | undefined = resolved[index];
    if (typeof entry === 'undefined') {
      continue;
    }
    output.push(entry);
    const subtree: readonly WalkEntry[] | undefined = subtrees[index];
    if (typeof subtree !== 'undefined') {
      output.push(...subtree);
    }
  }
  return output;
};
