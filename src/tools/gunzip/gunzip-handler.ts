import type { GunzipInput } from './gunzip-input.js';
import { GunzipTransform } from './decompress-gunzip.js';
import { GzipStyleHandler } from '@/tools/shared/gzip/gzip-style-handler.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { TransformMode } from '@/tools/shared/gzip/transform-mode.js';

const DEFAULT_SUFFIX = '.gz';

/** Handler implementing the `gunzip` tool. */
export class GunzipHandler extends GzipStyleHandler<GunzipInput> implements ToolHandler<GunzipInput> {
  private readonly defaultSuffix: string = DEFAULT_SUFFIX;

  protected mode(input: Ro<GunzipInput>): TransformMode {
    const suffix: string = input.suffix ?? this.defaultSuffix;
    return new GunzipTransform(suffix);
  }
}
