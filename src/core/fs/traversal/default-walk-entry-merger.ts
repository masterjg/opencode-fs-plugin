import { ONE } from '../../support/numbers/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { WalkEntry } from './walk-entry.js';
import type { WalkEntryMerger } from './walk-entry-merger.js';
import { ZERO } from '../../support/numbers/zero.js';

/** Default ordered merger for resolved entries and recursive subtrees. */
export class DefaultWalkEntryMerger implements WalkEntryMerger {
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
