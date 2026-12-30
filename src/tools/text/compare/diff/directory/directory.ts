import type { ComputeTextDiff } from '@/tools/text/compare/diff/compute-text-diff.js';
import type { Entry as DiffDirectoryEntry } from '@/tools/text/compare/diff/directory/entry.js';
import { Tree as DiffDirectoryTree } from '@/tools/text/compare/diff/directory/tree.js';
import type { Entry as DiffEntry } from '@/tools/text/compare/diff/entry.js';
import type { Input as DiffInput } from '@/tools/text/compare/diff/input.js';
import type { Targets as DiffTargets } from '@/tools/text/compare/diff/targets.js';
import { DirectoryRenderer } from '@/tools/text/compare/diff/directory/directory-renderer.js';
import type { FormatDiff } from '@/tools/text/compare/diff/format-diff.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { PathPair } from '@/core/contracts/path-pair.js';
import type { RenderedDiffEntry } from '@/tools/text/compare/diff/directory/rendered-diff-entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Compares two directory operands into a diff tool result.
 */
export class Directory {
  private readonly formatter: FormatDiff;

  private readonly renderer: DirectoryRenderer;

  private readonly tree: DiffDirectoryTree;

  /**
   * Creates the directory instance.
   *
   * @param entries The entries input.
   * @param formatter The formatter input.
   * @param differ The differ input.
   */
  public constructor(
    entries: DiffDirectoryEntry,
    formatter: FormatDiff,
    differ: Ro<ComputeTextDiff>,
  ) {
    this.formatter = formatter;
    this.renderer = new DirectoryRenderer(entries, differ);
    this.tree = new DiffDirectoryTree(entries);
  }

  /**
   * Checks the differences condition.
   *
   * @param rendered The rendered input.
   * @returns The resulting value.
   */
  private static hasDifferences(rendered: readonly Ro<RenderedDiffEntry>[]): boolean {
    return rendered.some((entry: Ro<RenderedDiffEntry>): boolean => entry.differs);
  }

  /**
   * Handles the present operation.
   *
   * @param rendered The rendered input.
   * @returns The resulting value.
   */
  private static present(rendered: readonly Ro<RenderedDiffEntry>[]): string[] {
    const lines: string[] = [];
    for (const entry of rendered) {
      if (typeof entry.line !== 'undefined') {
        lines.push(entry.line);
      }
    }
    return lines;
  }

  /**
   * Compares two directories or reports the directory mismatch outcome.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param targets The targets input.
   * @returns The resulting value.
   */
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
    const rendered: RenderedDiffEntry[] = await this.renderer.renderItems(
      ctx,
      input,
      items,
    );
    const lines: string[] = Directory.present(rendered);
    return this.formatter.result(!Directory.hasDifferences(rendered), lines.join(''));
  }

  /**
   * Handles the mismatch result operation.
   *
   * @param input The input argument.
   * @param targets The targets input.
   * @returns The resulting value.
   */
  private mismatchResult(input: Ro<DiffInput>, targets: Ro<DiffTargets>): ToolResult | undefined {
    if (targets.leftStats.isDirectory() !== targets.rightStats.isDirectory()) {
      return this.formatter.result(
        false,
        `File ${input.left} is a directory while file ${input.right} is not\n`,
      );
    }
    return NO_VALUE;
  }
}
