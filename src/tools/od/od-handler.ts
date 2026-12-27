import { BlockResultBuilder } from '@/tools/shared/text/block-result.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { CollectedTextInput } from '@/tools/shared/text/collected-text-input.js';
import { CollectingTextInputReader } from '@/tools/shared/text/read-text-input.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FormatOdDump } from './format-od-dump.js';
import type { IO } from '@/core/contracts/io.js';
import type { OdDumper } from './od-dumper.js';
import type { OdInput } from './od-input.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/resolve-read-targets.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxTextInputOpener } from '@/tools/shared/text/open-text-input.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TextInputCollector } from '@/tools/shared/text/text-input-collector.js';
import type { TextResultBuilder } from '@/tools/shared/text/text-result-builder.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes od requests by reading bytes and formatting dump lines. */
export class OdHandler implements ToolHandler<OdInput> {
  private readonly collector: TextInputCollector;

  private readonly dumper: OdDumper = new FormatOdDump();

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly sixteen: number = SIXTEEN;

  private readonly zero: number = ZERO;

  public constructor() {
    const reader: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.collector = new CollectingTextInputReader(
      new SandboxTextInputOpener(new PermissionCheckingReadTargetResolver(), reader),
      reader,
    );
  }

  /** Executes one od request and returns formatted dump lines. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<OdInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const collected: CollectedTextInput = await this.collector.read(
      ctx,
      input.paths ?? [],
      io.stdin,
    );
    const data: Buf = collected.data;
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
  }
}
