import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { HeadInput } from './head-input.js';
import type { HeadRangeSelection } from './head-range-selection.js';
import { HeadRangeSelector } from './select-head-range.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import { ONE } from '@/core/support/numbers/one.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/resolve-read-targets.js';
import type { ReadTargetResolver } from '@/core/sandbox/read-target-resolver.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes head calls over resolved files or stdin. */
export class HeadHandler implements ToolHandler<HeadInput> {
  private readonly resolver: ReadTargetResolver = new PermissionCheckingReadTargetResolver();

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly selector: HeadRangeSelection;

  private readonly stream: StreamReader;

  public constructor() {
    const stream: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.stream = stream;
    this.selector = new HeadRangeSelector(stream);
  }

  private static needsHeader(count: number, input: Ro<HeadInput>): boolean {
    if (input.quiet ?? false) {
      return false;
    }
    return count > ONE || (input.verbose ?? false);
  }

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<HeadInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    this.selector.assertOptions(input);
    const paths: readonly string[] = input.paths ?? [];
    const targets: InputTarget[] = await this.resolver.resolve(ctx, paths);
    const output: Buffer[] = await this.readTargets(
      ctx,
      targets,
      input,
      io,
    );
    return this.results.text(Buffer.concat(output).toString('utf8'), { paths });
  }

  private async readTargets(
    ctx: Ro<RunContext>,
    targets: readonly InputTarget[],
    input: Ro<HeadInput>,
    io: Ro<IO>,
  ): Promise<Buffer[]> {
    if (targets.length === ZERO) {
      const stream: Ro<AsyncIterable<Buffer>> = this.stream.inputStream([], io.stdin);
      return [await this.selector.select(stream, input)];
    }
    const header: boolean = HeadHandler.needsHeader(targets.length, input);
    const groups: Buffer[][] = await ctx.tasks.map({
      items: targets,
      mapper: async (target: Ro<InputTarget>): Promise<Buffer[]> => {
        const data: Buffer = await this.selector.select(
          this.stream.readFiles([target.full]),
          input,
        );
        if (!header) {
          return [data];
        }
        return [
          Buffer.from(`==> ${target.requested} <==\n`, 'utf8'),
          data,
        ];
      },
      signal: ctx.signal,
    });
    return groups.flat();
  }
}
