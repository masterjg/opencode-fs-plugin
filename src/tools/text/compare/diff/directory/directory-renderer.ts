import type { ComputeTextDiff } from '@/tools/text/compare/diff/compute-text-diff.js';
import { DiffContext } from '@/tools/text/compare/diff/diff-context.js';
import type { Entry as DiffDirectoryEntry } from '@/tools/text/compare/diff/directory/entry.js';
import type { Entry as DiffEntry } from '@/tools/text/compare/diff/entry.js';
import type { Input as DiffInput } from '@/tools/text/compare/diff/input.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { RenderedDiffEntry } from '@/tools/text/compare/diff/directory/rendered-diff-entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Renders directory diff entries into lines.
 */
export class DirectoryRenderer {
  private readonly differ: Ro<ComputeTextDiff>;

  private readonly entries: DiffDirectoryEntry;

  /**
   * Creates the renderer instance.
   *
   * @param entries The entries input.
   * @param differ The differ input.
   */
  public constructor(entries: DiffDirectoryEntry, differ: Ro<ComputeTextDiff>) {
    this.differ = differ;
    this.entries = entries;
  }

  /**
   * Renders the items.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param items The items input.
   * @returns The resulting value.
   */
  public async renderItems(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    items: Ro<DiffEntry[]>,
  ): Promise<RenderedDiffEntry[]> {
    const unified: number = input.unified ?? DiffContext.unifiedLines;
    return await ctx.tasks.map({
      items,

      /**
       * Handles the mapper operation.
       *
       * @param item The item input.
       * @returns The resulting value.
       */
      mapper: async (item: Ro<DiffEntry>): Promise<RenderedDiffEntry> => await this.renderItem(
        ctx,
        item,
        unified,
      ),
      signal: ctx.signal,
    });
  }

  /**
   * Renders the file.
   *
   * @param ctx The ctx input.
   * @param item The item input.
   * @param unified The unified input.
   * @returns The resulting value.
   */
  private async renderFile(
    ctx: Ro<RunContext>,
    item: Ro<Extract<DiffEntry, { readonly kind: 'file' }>>,
    unified: number,
  ): Promise<RenderedDiffEntry> {
    const [oldData, newData]: [Buffer, Buffer] = await Promise.all([
      this.entries.readFile(ctx, item.left),
      this.entries.readFile(ctx, item.right),
    ]);
    if (oldData.equals(newData)) {
      return {
        differs: false,
        line: NO_VALUE,
      };
    }
    return {
      differs: true,
      line: this.differ.patch({
        left: item.left,
        newText: newData.toString('utf8'),
        oldText: oldData.toString('utf8'),
        right: item.right,
        unified,
      }),
    };
  }

  /**
   * Renders the item.
   *
   * @param ctx The ctx input.
   * @param item The item input.
   * @param unified The unified input.
   * @returns The resulting value.
   */
  private async renderItem(
    ctx: Ro<RunContext>,
    item: Ro<DiffEntry>,
    unified: number,
  ): Promise<RenderedDiffEntry> {
    if (item.kind === 'common-directory') {
      return {
        differs: false,
        line: item.text,
      };
    }
    if (item.kind === 'text') {
      return {
        differs: true,
        line: item.text,
      };
    }
    return await this.renderFile(
      ctx,
      item,
      unified,
    );
  }
}
