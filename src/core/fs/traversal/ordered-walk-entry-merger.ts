import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/**
 * Ordered merger for resolved entries and recursive subtrees.
 */
export class OrderedWalkEntryMerger {
  private readonly indexStep: number = SequenceIndexes.next;

  private readonly startIndex: number = SequenceIndexes.first;

  /**
   * Handles the merge operation.
   *
   * @param resolved The resolved input.
   * @param subtrees The subtrees input.
   * @returns The resulting value.
   */
  public merge(
    resolved: Ro<readonly (WalkEntry | undefined)[]>,
    subtrees: Ro<readonly (WalkEntry[] | undefined)[]>,
  ): WalkEntry[] {
    const output: WalkEntry[] = [];
    for (
      let index = this.startIndex;
      index < resolved.length;
      index += this.indexStep
    ) {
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
