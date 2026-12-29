import type { GunzipInput } from './input.js';
import { GunzipTransform } from './transform.js';
import { GzipStyleHandler } from '@/core/archive/gzip/style-handler.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolHandler } from '@/core/contracts/tool/handler.js';
import type { TransformMode } from '@/core/archive/gzip/transform/mode.js';

const DEFAULT_SUFFIX = '.gz';

/** Handler implementing the `gunzip` tool. */
export class GunzipHandler extends GzipStyleHandler<GunzipInput> implements ToolHandler<GunzipInput> {
  private readonly defaultSuffix: string = DEFAULT_SUFFIX;

  protected mode(input: Ro<GunzipInput>): TransformMode {
    const suffix: string = input.suffix ?? this.defaultSuffix;
    return new GunzipTransform(suffix);
  }
}
