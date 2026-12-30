import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { ArchiveCreator as ZipArchiveCreator } from '@/tools/archive/zip/archive-creator.js';
import type { Input as ZipInput } from '@/tools/archive/zip/input.js';

/**
 * Handler implementing the `zip` tool.
 */
export class Handler implements ToolHandler<ZipInput> {
  private readonly creator: ZipArchiveCreator = new ZipArchiveCreator();

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<ZipInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.creator.create(
      ctx,
      input,
      io,
    );
  }
}
