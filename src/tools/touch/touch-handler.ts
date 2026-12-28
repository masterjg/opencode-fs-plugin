import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { PathChangeToolHandler } from '@/core/fs/path-tools/path-change-tool-handler.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { TouchFileApplier } from './touch-file-applier.js';
import type { TouchInput } from './touch-input.js';
import { TouchOperator } from './touch-operator.js';
import { TouchTimeParser } from './touch-time-parser.js';
import type { TouchTimeResolver } from './touch-time-resolver.js';
import type { TouchTimes } from './touch-times.js';

/** Handler implementing the `touch` tool. */
export class TouchHandler extends PathChangeToolHandler<TouchInput> implements ToolHandler<TouchInput> {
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
