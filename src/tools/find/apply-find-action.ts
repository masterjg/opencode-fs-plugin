import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { DeleteFindEntry } from './delete-find-entry.js';
import type { FindAction } from './find-action.js';
import type { FindActionApplying } from './find-action-applying.js';
import type { FindEntry } from './find-entry.js';
import type { FindEntryDeleting } from './find-entry-deleting.js';
import type { FindEntryTrashing } from './find-entry-trashing.js';
import type { FindInput } from './find-input.js';
import type { FindTrashPathProvider } from './find-trash-path-provider.js';
import type { FindTrashPaths } from './find-trash-paths.js';
import { ResolveFindTrashPath } from './resolve-find-trash-path.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { TrashFindEntry } from './trash-find-entry.js';
import { ZERO } from '@/core/support/numbers/zero.js';

interface TrashResult {
  readonly root: string;
  readonly trashed: string[];
}

/**
 * Applies delete and trash actions to matched find entries.
 * Removals use the `fs_rm` or `fs_trash` gates through `permissionFor`;
 * trash directory access uses that action's trusted assertions.
 */
export class ApplyFindAction implements FindActionApplying {
  private readonly deleteEntry: Ro<FindEntryDeleting> = new DeleteFindEntry();

  private readonly paths: FindTrashPathProvider = new ResolveFindTrashPath();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly trashEntry: Ro<FindEntryTrashing> = new TrashFindEntry();

  private readonly zero: number = ZERO;

  /** Executes the selected action and returns removed or trashed metadata. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    action: Exclude<FindAction, 'print'>,
    found: readonly Ro<FindEntry>[],
  ): Promise<ToolResult> {
    const unique: FindEntry[] = this.select(found);
    if (unique.length === this.zero) {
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
    const result: TrashResult = await this.trashAll(ctx, unique);
    return this.results.text('', {
      action,
      found: found.length,
      trash: result.root,
      trashed: result.trashed,
    });
  }

  /** Deletes every unique entry sequentially and collects removed paths. */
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

  /** Builds the empty action result metadata for delete or trash. */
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

  /** Filters the root directory, orders deepest-first, and deduplicates entries. */
  private select(found: readonly Ro<FindEntry>[]): FindEntry[] {
    const zero: number = this.zero;
    const targets: FindEntry[] = found
      .filter((entry: Ro<FindEntry>): boolean => !(entry.isRoot && entry.stats.isDirectory()))
      .sort((left: Ro<FindEntry>, right: Ro<FindEntry>): number => {
        const depthOrder: number = right.depth - left.depth;
        return depthOrder === zero ? left.full.localeCompare(right.full) : depthOrder;
      });
    return [...new Map(targets.map((entry: Ro<FindEntry>): [string, FindEntry] => [entry.full, entry])).values()];
  }

  /** Prepares the trash root and moves every unique entry into it. */
  private async trashAll(ctx: Ro<RunContext>, entries: readonly Ro<FindEntry>[]): Promise<TrashResult> {
    const directories: FindTrashPaths = await this.paths.prepare(
      ctx.runtime,
      async (resources: readonly string[]): Promise<void> => {
        await ctx.permissionFor('fs_trash').assertTrusted(resources);
      },
    );
    const trashed: string[] = [];
    await ctx.tasks.eachSequential(entries, async (entry: Ro<FindEntry>): Promise<void> => {
      trashed.push(await this.trashEntry.trash(
        ctx,
        directories,
        entry.full,
      ));
    });
    return {
      root: directories.root,
      trashed,
    };
  }
}
