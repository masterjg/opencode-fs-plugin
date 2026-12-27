import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ExtractStrings } from './extract-strings.js';
import { FOUR } from '@/core/support/numbers/four.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/resolve-read-targets.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { StringExtractor } from './string-extractor.js';
import type { StringsInput } from './strings-input.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes strings requests over files or stdin. */
export class StringsHandler implements ToolHandler<StringsInput> {
  private readonly extractor: StringExtractor = new ExtractStrings();

  private readonly four: number = FOUR;

  private readonly reader: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly resolver: PermissionCheckingReadTargetResolver = new PermissionCheckingReadTargetResolver();

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly zero: number = ZERO;

  /** Executes one strings request and joins extracted runs. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<StringsInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const targets: InputTarget[] = await this.resolver.resolve(ctx, input.paths ?? []);
    const minLength: number = input.minLength ?? this.four;
    if (targets.length === this.zero) {
      const data: Buf = await this.reader.collect(this.reader.inputStream([], io.stdin));
      return this.results.text(this.extractor.extract(data, minLength), { files: this.zero });
    }
    const chunks: string[] = await ctx.tasks.map({
      items: targets,
      mapper: async (target: InputTarget): Promise<string> => {
        const data: Buf = await this.reader.collect(this.reader.readFiles([target.full]));
        return this.extractor.extract(data, minLength);
      },
      signal: ctx.signal,
    });
    return this.results.text(chunks.join(''), { files: targets.length });
  }
}
