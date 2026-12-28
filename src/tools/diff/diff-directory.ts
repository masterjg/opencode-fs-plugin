import type { ComputeTextDiff } from './compute-text-diff.js';
import type { DiffDirectoryEntry } from './diff-directory-entry.js';
import { DiffDirectoryTree } from './diff-directory-tree.js';
import type { DiffEntry } from './diff-entry.js';
import type { DiffInput } from './diff-input.js';
import type { DiffTargets } from './diff-targets.js';

import type { FormatDiff } from './format-diff.js';

import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { PathPair } from '@/core/contracts/path-pair.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { THREE } from '@/core/support/numbers/three.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Compares two directory operands into a diff tool result. */
export class DiffDirectory {
  private readonly differ: Ro<ComputeTextDiff>;

  private readonly entries: DiffDirectoryEntry;

  private readonly formatter: FormatDiff;

  private readonly tree: DiffDirectoryTree;

  private readonly zero: number = ZERO;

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

  private static present(rendered: Ro<readonly (string | undefined)[]>): string[] {
    return rendered.filter(
      (line: string | undefined): line is string => typeof line !== 'undefined',
    );
  }

  /** Compares two directories or reports the non-recursive outcome. */
  public async compare(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    targets: Ro<DiffTargets>,
  ): Promise<ToolResult> {
    const immediate: ToolResult | undefined = this.immediateResult(input, targets);
    if (typeof immediate !== 'undefined') {
      return immediate;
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
    const lines: string[] = await this.renderItems(
      ctx,
      input,
      items,
    );
    return this.formatter.result(lines.length === this.zero, lines.join(''));
  }

  private immediateResult(input: Ro<DiffInput>, targets: Ro<DiffTargets>): ToolResult | undefined {
    if (targets.leftStats.isDirectory() !== targets.rightStats.isDirectory()) {
      return this.formatter.result(
        false,
        `File ${input.left} is a directory while file ${input.right} is not\n`,
      );
    }
    if (!(input.recursive ?? false)) {
      return this.formatter.result(false, `Common subdirectories: ${input.left} and ${input.right}\n`);
    }
    return NO_VALUE;
  }

  private async renderItem(
    ctx: Ro<RunContext>,
    item: Ro<DiffEntry>,
    unified: number,
  ): Promise<string | undefined> {
    if (item.kind === 'text') {
      return item.text;
    }
    const [oldData, newData]: [Buffer, Buffer] = await Promise.all([
      this.entries.readFile(ctx, item.left),
      this.entries.readFile(ctx, item.right),
    ]);
    if (oldData.equals(newData)) {
      return NO_VALUE;
    }
    return this.differ.patch({
      left: item.left,
      newText: newData.toString('utf8'),
      oldText: oldData.toString('utf8'),
      right: item.right,
      unified,
    });
  }

  private async renderItems(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    items: Ro<DiffEntry[]>,
  ): Promise<string[]> {
    const unified: number = input.unified ?? THREE;
    const rendered: (string | undefined)[] = await ctx.tasks.map({
      items,
      mapper: async (item: Ro<DiffEntry>): Promise<string | undefined> => await this.renderItem(
        ctx,
        item,
        unified,
      ),
      signal: ctx.signal,
    });
    return DiffDirectory.present(rendered);
  }
}
