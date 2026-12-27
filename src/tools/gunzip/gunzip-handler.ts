import type { GunzipInput } from './gunzip-input.js';
import { GunzipTransform } from './decompress-gunzip.js';
import { GzipTransformRunner } from '@/tools/shared/gzip/run-gzip-transform.js';
import type { GzipTransformRunning } from '@/tools/shared/gzip/gzip-transform-running.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { TransformMode } from '@/tools/shared/gzip/transform-mode.js';

const DEFAULT_SUFFIX = '.gz';

/** Handler implementing the `gunzip` tool. */
export class GunzipHandler implements ToolHandler<GunzipInput> {
  private readonly defaultSuffix: string = DEFAULT_SUFFIX;

  private readonly runner: Ro<GzipTransformRunning> = new GzipTransformRunner();

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<GunzipInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const mode: TransformMode = new GunzipTransform(input.suffix ?? this.defaultSuffix);
    return await this.runner.run(ctx, {
      input,
      io,
      mode,
    });
  }
}
