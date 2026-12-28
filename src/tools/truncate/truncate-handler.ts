import { FsError } from '@/core/support/errors/fs-error.js';
import { PathChangeToolHandler } from '@/core/fs/path-tools/path-change-tool-handler.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { TruncateApplier } from './truncate-applier.js';
import { TruncateFileOperator } from './truncate-file-operator.js';
import type { TruncateInput } from './truncate-input.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Handler implementing the `truncate` tool. */
export class TruncateHandler extends PathChangeToolHandler<TruncateInput> implements ToolHandler<TruncateInput> {
  public async execute(ctx: Ro<RunContext>, input: Ro<TruncateInput>): Promise<ToolResult> {
    if (typeof input.size === 'undefined' && typeof input.reference === 'undefined') {
      throw new FsError('size or reference is required.', 'invalid');
    }
    const applier: TruncateApplier = new TruncateFileOperator(ctx.runtime);
    const referenceSize: number = typeof input.reference === 'undefined'
      ? ZERO
      : await applier.referenceSize(ctx, input.reference);
    const applyPath = async (requested: string): Promise<boolean> => await applier.apply(
      ctx,
      input,
      referenceSize,
      requested,
    );
    return await this.executeChanges(
      ctx,
      input.paths,
      applyPath,
    );
  }
}
