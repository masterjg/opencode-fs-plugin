import { FsError } from '@/core/errors/fs-error.js';
import { PathChangeToolHandler } from '@/core/fs/path-tools/path-change-tool-handler.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { FileOperator as TruncateFileOperator } from '@/tools/filesystem/modify/truncate/file-operator.js';
import type { Input as TruncateInput } from '@/tools/filesystem/modify/truncate/input.js';

const DEFAULT_REFERENCE_SIZE = 0;

/**
 * Handler implementing the `truncate` tool.
 */
export class Handler extends PathChangeToolHandler<TruncateInput> implements ToolHandler<TruncateInput> {
  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<TruncateInput>): Promise<ToolResult> {
    if (typeof input.size === 'undefined' && typeof input.reference === 'undefined') {
      throw new FsError('size or reference is required.', 'invalid');
    }
    const applier: TruncateFileOperator = new TruncateFileOperator(ctx.runtime);
    const referenceSize: number = typeof input.reference === 'undefined'
      ? DEFAULT_REFERENCE_SIZE
      : await applier.referenceSize(ctx, input.reference);

    /**
     * Applies the path.
     *
     * @param requested The requested input.
     * @returns The resulting value.
     */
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
