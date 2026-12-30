import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { DetectFileType } from '@/tools/filesystem/inspect/file/detect-file-type.js';
import type { Input as FileInput } from '@/tools/filesystem/inspect/file/input.js';
import { TypeLineRenderer as FileTypeLineRenderer } from '@/tools/filesystem/inspect/file/type-line-renderer.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import {
  PermissionCheckingReadTargetResolver,
} from '@/core/sandbox/targets/permission-checking-read-target-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Handler implementing the `file` tool.
 */
export class Handler implements ToolHandler<FileInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Handles the lines operation.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static async lines(ctx: Ro<RunContext>, input: Ro<FileInput>): Promise<string[]> {
    const resolver: PermissionCheckingReadTargetResolver = new PermissionCheckingReadTargetResolver();
    const targets: InputTarget[] = await resolver.resolve(ctx, input.paths);
    const detector: DetectFileType = new DetectFileType(ctx.runtime);
    const renderer: FileTypeLineRenderer = new FileTypeLineRenderer(input.mime ?? false);
    return await ctx.tasks.map({
      items: targets,

      /**
       * Handles the mapper operation.
       *
       * @param target The target input.
       * @returns The resulting value.
       */
      mapper: async (target: InputTarget): Promise<string> => renderer.render(
        target.requested,
        await detector.detect(target.full),
      ),
      signal: ctx.signal,
    });
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<FileInput>): Promise<ToolResult> {
    const lines: string[] = await Handler.lines(ctx, input);
    return this.results.text(`${lines.join('\n')}\n`, { files: lines.length });
  }
}
