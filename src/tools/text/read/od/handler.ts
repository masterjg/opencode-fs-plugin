import { BlockResultBuilder } from '@/core/text/block-result-builder.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';

import { FormatOdDump } from './format-od-dump.js';

import type { Input as OdInput } from './input.js';
import { SIXTEEN } from '@/core/support/numbers/values/sixteen.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

/** Executes od requests by reading bytes and formatting dump lines. */
export class Handler extends TextToolHandler<OdInput> implements ToolHandler<OdInput> {
  private readonly dumper: FormatOdDump = new FormatOdDump();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly sixteen: number = SIXTEEN;

  private readonly zero: number = ZERO;

  /** Executes one od request and returns formatted dump lines. */
  public readonly execute: ToolHandler<OdInput>['execute'] = async (
    ctx,
    input,
    io,
  ): Promise<ToolResult> => {
    const data: Buf = (await this.collect(ctx, { input, io })).data;
    const offset: number = input.offset ?? this.zero;
    const end: number = typeof input.length === 'undefined'
      ? data.length
      : Math.min(data.length, offset + input.length);
    const slice: Buffer = data.subarray(offset, end);
    const lines: string[] = this.dumper.format(
      slice,
      offset,
      input.width ?? this.sixteen,
    );
    const builder: FactoryResultBuilder = new BlockResultBuilder(this.results);
    return builder.build(lines, { bytes: slice.length });
  };
}
