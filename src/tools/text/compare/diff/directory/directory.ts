import type { ComputeTextDiff } from '@/tools/text/compare/diff/compute-text-diff.js';
import { DiffContext } from '@/tools/text/compare/diff/diff-context.js';
import type { Entry as DiffDirectoryEntry } from '@/tools/text/compare/diff/directory/entry.js';
import { Tree as DiffDirectoryTree } from '@/tools/text/compare/diff/directory/tree.js';
import type { Entry as DiffEntry } from '@/tools/text/compare/diff/entry.js';
import type { Input as DiffInput } from '@/tools/text/compare/diff/input.js';
import type { Targets as DiffTargets } from '@/tools/text/compare/diff/targets.js';
import type { FormatDiff } from '@/tools/text/compare/diff/format-diff.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { PathPair } from '@/core/contracts/path-pair.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

interface RenderedDiffEntry {
  readonly differs: boolean;
  readonly line: string | undefined;
}

/** Compares two directory operands into a diff tool result. */
export class Directory {
  private readonly differ: Ro<ComputeTextDiff>;

  private readonly entries: DiffDirectoryEntry;

  private readonly formatter: FormatDiff;

  private readonly tree: DiffDirectoryTree;

  public constructor(
    entries: DiffDirectoryEntry,
    formatter: FormatDiff,
    differ: Ro<ComputeTextDiff>,
  ) {
    this.differ = differ;
    this.entries = entries;
    this.formatter = formatter;
    this.tree = new DiffDirectoryTree(entries);
  }

  private static hasDifferences(rendered: readonly Ro<RenderedDiffEntry>[]): boolean {
    return rendered.some((entry: Ro<RenderedDiffEntry>): boolean => entry.differs);
  }

  private static present(rendered: readonly Ro<RenderedDiffEntry>[]): string[] {
    const lines: string[] = [];
    for (const entry of rendered) {
      if (typeof entry.line !== 'undefined') {
        lines.push(entry.line);
      }
    }
    return lines;
  }

  /** Compares two directories or reports the directory mismatch outcome. */
  public async compare(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    targets: Ro<DiffTargets>,
  ): Promise<ToolResult> {
    const mismatch: ToolResult | undefined = this.mismatchResult(input, targets);
    if (typeof mismatch !== 'undefined') {
      return mismatch;
    }
    const pair: PathPair = {
      left: targets.left.full,
      right: targets.right.full,
    };

    const items: DiffEntry[] = await this.tree.collect(
      ctx,
      input,
      pair,
    );

    const rendered: RenderedDiffEntry[] = await this.renderItems(
      ctx,
      input,
      items,
    );

    const lines: string[] = Directory.present(rendered);
    return this.formatter.result(!Directory.hasDifferences(rendered), lines.join(''));
  }

  private mismatchResult(input: Ro<DiffInput>, targets: Ro<DiffTargets>): ToolResult | undefined {
    if (targets.leftStats.isDirectory() !== targets.rightStats.isDirectory()) {
      return this.formatter.result(
        false,
        `File ${input.left} is a directory while file ${input.right} is not\n`,
      );
    }
    return NO_VALUE;
  }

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

  private async renderItems(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    items: Ro<DiffEntry[]>,
  ): Promise<RenderedDiffEntry[]> {
    const unified: number = input.unified ?? DiffContext.unifiedLines;
    return await ctx.tasks.map({
      items,
      mapper: async (item: Ro<DiffEntry>): Promise<RenderedDiffEntry> => await this.renderItem(
        ctx,
        item,
        unified,
      ),
      signal: ctx.signal,
    });
  }
}
