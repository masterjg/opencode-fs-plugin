import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { TouchFileApplier } from './touch-file-applier.js';
import type { TouchInput } from './touch-input.js';
import { TouchOperator } from './apply-touch.js';
import { TouchTimeParser } from './parse-touch-time.js';
import type { TouchTimeResolver } from './touch-time-resolver.js';
import type { TouchTimes } from './touch-times.js';

/** Handler implementing the `touch` tool. */
export class TouchHandler implements ToolHandler<TouchInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  public async execute(ctx: Ro<RunContext>, input: Ro<TouchInput>): Promise<ToolResult> {
    const metadata = new RuntimeFileMetadataReader({
      errors: new ErrnoErrorNormalizer(),
      runtime: ctx.runtime,
    });
    const resolver: TouchTimeResolver = new TouchTimeParser(
      ctx.runtime,
      metadata,
    );
    const times: TouchTimes = await resolver.resolve(ctx, input);
    const applier: TouchFileApplier = new TouchOperator(ctx.runtime);
    const changed: string[] = [];
    await ctx.tasks.eachSequential(input.paths, async (requested: string): Promise<void> => {
      if (await applier.apply(
        ctx,
        input,
        times,
        requested,
      )) {
        changed.push(requested);
      }
    });
    return this.results.text('', { changed });
  }
}
