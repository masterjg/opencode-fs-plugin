import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { DeleteFindEntry } from '@/tools/search/find/traversal/delete-find-entry.js';
import type { Action as FindAction } from '@/tools/search/find/action.js';
import type { Entry as FindEntry } from '@/tools/search/find/entry.js';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Batch as TrashBatch } from '@/core/fs/trash/batch.js';
import { XdgHomeTrash } from '@/core/fs/trash/xdg-home-trash.js';

const EQUAL_DEPTH_ORDER = 0;

interface TrashResult {
  readonly root: string;
  readonly trashed: string[];
}

/**
 * Applies delete and trash actions to matched find entries.
 * Removals use the `fs_rm` or `fs_trash` gates through `permissionFor`;
 * trash directory access uses that action's trusted assertions.
 */
export class ApplyFindAction {
  private readonly deleteEntry: DeleteFindEntry = new DeleteFindEntry();

  private readonly equalDepthOrder: number = EQUAL_DEPTH_ORDER;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Prepares the trash root and moves every unique entry into it.
   *
   * @param ctx The ctx input.
   * @param entries The entries input.
   * @returns The resulting value.
   */
  private static async trashAll(ctx: Ro<RunContext>, entries: readonly Ro<FindEntry>[]): Promise<TrashResult> {
    const batch: TrashBatch = await new XdgHomeTrash(ctx.runtime).trashAll(
      ctx,
      entries.map((entry: Ro<FindEntry>): string => entry.full),
    );
    return {
      root: batch.directories.root,
      trashed: [...batch.trashed],
    };
  }

  /**
   * Executes the selected action and returns removed or trashed metadata.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param action The action input.
   * @param found The found input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    action: Exclude<FindAction, 'print'>,
    found: readonly Ro<FindEntry>[],
  ): Promise<ToolResult> {
    const unique: FindEntry[] = this.select(found);
    if (unique.length === CollectionSizes.empty) {
      return this.emptyResult(action, found.length);
    }
    if (action === 'delete') {
      const removed: string[] = await this.deleteAll(
        ctx,
        input,
        unique,
      );
      return this.results.text('', {
        action,
        found: found.length,
        removed,
      });
    }
    const result: TrashResult = await ApplyFindAction.trashAll(ctx, unique);
    return this.results.text('', {
      action,
      found: found.length,
      trash: result.root,
      trashed: result.trashed,
    });
  }

  /**
   * Deletes every unique entry sequentially and collects removed paths.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param entries The entries input.
   * @returns The resulting value.
   */
  private async deleteAll(
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    entries: readonly Ro<FindEntry>[],
  ): Promise<string[]> {
    const removed: string[] = [];
    await ctx.tasks.eachSequential(entries, async (entry: Ro<FindEntry>): Promise<void> => {
      removed.push(await this.deleteEntry.delete(
        ctx,
        input,
        entry.full,
      ));
    });
    return removed;
  }

  /**
   * Builds the empty action result metadata for delete or trash.
   *
   * @param action The action input.
   * @param foundCount The found count input.
   * @returns The resulting value.
   */
  private emptyResult(action: Exclude<FindAction, 'print'>, foundCount: number): ToolResult {
    if (action === 'delete') {
      return this.results.text('', {
        action,
        found: foundCount,
        removed: [],
      });
    }
    return this.results.text('', {
      action,
      found: foundCount,
      trashed: [],
    });
  }

  /**
   * Filters the root directory, orders deepest-first, and deduplicates entries.
   *
   * @param found The found input.
   * @returns The resulting value.
   */
  private select(found: readonly Ro<FindEntry>[]): FindEntry[] {
    const targets: FindEntry[] = found
      .filter((entry: Ro<FindEntry>): boolean => !(entry.isRoot && entry.stats.isDirectory()))
      .sort((left: Ro<FindEntry>, right: Ro<FindEntry>): number => {
        const depthOrder: number = right.depth - left.depth;
        return depthOrder === this.equalDepthOrder ? left.full.localeCompare(right.full) : depthOrder;
      });
    return [...new Map(targets.map((entry: Ro<FindEntry>): [string, FindEntry] => [entry.full, entry])).values()];
  }
}
