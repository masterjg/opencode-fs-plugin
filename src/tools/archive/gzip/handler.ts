import type { GzipInput } from './input.js';
import { GzipStyleHandler } from '@/core/archive/gzip/style-handler.js';
import { GzipTransform } from './transform.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SIX } from '@/core/support/numbers/digits/six.js';
import type { ToolHandler } from '@/core/contracts/tool/handler.js';
import type { TransformMode } from '@/core/archive/gzip/transform/mode.js';

/** Handler implementing the `gzip` tool. */
export class GzipHandler extends GzipStyleHandler<GzipInput> implements ToolHandler<GzipInput> {
  private readonly defaultLevel: number = SIX;

  protected mode(input: Ro<GzipInput>): TransformMode {
    return new GzipTransform(input.level ?? this.defaultLevel);
  }
}
