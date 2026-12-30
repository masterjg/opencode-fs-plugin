import { GzipDefaults } from '@/tools/archive/gzip/gzip-defaults.js';
import type { Input as GzipInput } from '@/tools/archive/gzip/input.js';
import { StyleHandler as GzipStyleHandler } from '@/core/archive/gzip/style-handler.js';
import { Transform as GzipTransform } from '@/tools/archive/gzip/transform.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Mode as TransformMode } from '@/core/archive/gzip/transform/mode.js';

/**
 * Handler implementing the `gzip` tool.
 */
export class Handler extends GzipStyleHandler<GzipInput> implements ToolHandler<GzipInput> {
  private readonly defaultCompressionLevel: number = GzipDefaults.compressionLevel;

  /**
   * Handles the mode operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  protected mode(input: Ro<GzipInput>): TransformMode {
    return new GzipTransform(input.level ?? this.defaultCompressionLevel);
  }
}
