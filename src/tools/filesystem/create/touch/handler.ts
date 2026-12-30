import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { PathChangeToolHandler } from '@/core/fs/path-tools/path-change-tool-handler.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Input as TouchInput } from '@/tools/filesystem/create/touch/input.js';
import { Operator as TouchOperator } from '@/tools/filesystem/create/touch/operator.js';
import { TimeParser as TouchTimeParser } from '@/tools/filesystem/create/touch/time-parser.js';
import type { Times as TouchTimes } from '@/tools/filesystem/create/touch/times.js';

/**
 * Handler implementing the `touch` tool.
 */
export class Handler extends PathChangeToolHandler<TouchInput> implements ToolHandler<TouchInput> {
  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<TouchInput>): Promise<ToolResult> {
    const metadata = new RuntimeFileMetadataReader({
      errors: new ErrnoErrorNormalizer(),
      runtime: ctx.runtime,
    });
    const resolver: TouchTimeParser = new TouchTimeParser(
      ctx.runtime,
      metadata,
    );
    const times: TouchTimes = await resolver.resolve(ctx, input);
    const applier: TouchOperator = new TouchOperator(ctx.runtime);
    return await this.executeChanges(
      ctx,
      input.paths,
      async (requested: string): Promise<boolean> => await applier.apply(
        ctx,
        input,
        times,
        requested,
      ),
    );
  }
}
