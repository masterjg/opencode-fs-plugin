import { BlockResultBuilder } from '@/tools/shared/text/block-result-builder.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FormatOdDump } from './format-od-dump.js';
import type { OdDumper } from './od-dumper.js';
import type { OdInput } from './od-input.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import type { TextResultBuilder } from '@/tools/shared/text/text-result-builder.js';
import { TextToolHandler } from '@/tools/shared/text/text-tool-handler.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes od requests by reading bytes and formatting dump lines. */
export class OdHandler extends TextToolHandler<OdInput> implements ToolHandler<OdInput> {
  private readonly dumper: OdDumper = new FormatOdDump();

  private readonly results: ResultFactory = new BufferResultFactory();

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
    const builder: TextResultBuilder = new BlockResultBuilder(this.results);
    return builder.build(lines, { bytes: slice.length });
  };
}
