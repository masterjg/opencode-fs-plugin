import { ONE } from '../../support/numbers/digits/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { WalkEntry } from './walk-entry.js';

import { ZERO } from '../../support/numbers/digits/zero.js';

/** Ordered merger for resolved entries and recursive subtrees. */
export class OrderedWalkEntryMerger {
  private readonly one: number = ONE;

  private readonly zero: number = ZERO;

  public merge(
    resolved: Ro<readonly (WalkEntry | undefined)[]>,
    subtrees: Ro<readonly (WalkEntry[] | undefined)[]>,
  ): WalkEntry[] {
    const output: WalkEntry[] = [];
    for (let index = this.zero; index < resolved.length; index += this.one) {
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
  }
}
