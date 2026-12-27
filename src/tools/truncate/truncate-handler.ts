import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { TruncateApplier } from './truncate-applier.js';
import { TruncateFileOperator } from './truncate-file.js';
import type { TruncateInput } from './truncate-input.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Handler implementing the `truncate` tool. */
export class TruncateHandler implements ToolHandler<TruncateInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  public async execute(ctx: Ro<RunContext>, input: Ro<TruncateInput>): Promise<ToolResult> {
    if (typeof input.size === 'undefined' && typeof input.reference === 'undefined') {
      throw new FsError('size or reference is required.', 'invalid');
    }
    const applier: TruncateApplier = new TruncateFileOperator(ctx.runtime);
    const referenceSize: number = typeof input.reference === 'undefined'
      ? ZERO
      : await applier.referenceSize(ctx, input.reference);
    const changed: string[] = [];
    await ctx.tasks.eachSequential(input.paths, async (requested: string): Promise<void> => {
      if (await applier.apply(
        ctx,
        input,
        referenceSize,
        requested,
      )) {
        changed.push(requested);
      }
    });
    return this.results.text('', { changed });
  }
}
