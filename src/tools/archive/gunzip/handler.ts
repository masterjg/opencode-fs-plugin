import type { Input as GunzipInput } from '@/tools/archive/gunzip/input.js';
import { Transform as GunzipTransform } from '@/tools/archive/gunzip/transform.js';
import { StyleHandler as GzipStyleHandler } from '@/core/archive/gzip/style-handler.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Mode as TransformMode } from '@/core/archive/gzip/transform/mode.js';

const DEFAULT_SUFFIX = '.gz';

/**
 * Handler implementing the `gunzip` tool.
 */
export class Handler extends GzipStyleHandler<GunzipInput> implements ToolHandler<GunzipInput> {
  private readonly defaultSuffix: string = DEFAULT_SUFFIX;

  /**
   * Handles the mode operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  protected mode(input: Ro<GunzipInput>): TransformMode {
    const suffix: string = input.suffix ?? this.defaultSuffix;
    return new GunzipTransform(suffix);
  }
}
