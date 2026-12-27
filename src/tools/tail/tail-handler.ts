import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import { TailBufferSlicer } from './tail-follow-buffer.js';
import type { TailBufferSlicing } from './tail-buffer-slicing.js';
import { TailFollower } from './follow-tail.js';
import type { TailFollowing } from './tail-following.js';
import type { TailInput } from './tail-input.js';
import type { TailRange } from './tail-range.js';
import type { TailRangeSelecting } from './tail-range-selecting.js';
import { TailRangeSelector } from './select-tail-range.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes tail calls over resolved files or stdin, including bounded follow mode. */
export class TailHandler implements ToolHandler<TailInput> {
  private readonly follower: TailFollowing;

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly selector: TailRangeSelecting = new TailRangeSelector();

  private readonly slicer: TailBufferSlicing;

  private readonly stream: StreamReader;

  public constructor() {
    const stream: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());
    this.stream = stream;
    this.slicer = new TailBufferSlicer();
    this.follower = new TailFollower(this.slicer);
  }

  private static followTarget(targets: readonly InputTarget[]): InputTarget {
    const [target] = targets;
    if (typeof target === 'undefined' || targets.length !== ONE) {
      throw new FsError('follow requires exactly one file.', 'invalid');
    }
    return target;
  }

  private static async resolveTarget(
    ctx: Ro<RunContext>,
    requested: string,
    allowMissing: boolean,
  ): Promise<InputTarget> {
    let target: ResolvedTarget;
    try {
      target = await ctx.sandbox.resolveFollow(requested);
    } catch (error: unknown) {
      if (!allowMissing || !(error instanceof FsError) || error.code !== 'not-found') {
        throw error;
      }
      target = await ctx.sandbox.resolveForCreate(requested);
    }
    return {
      full: target.full,
      requested,
      target,
    };
  }

  private static async resolveTargets(
    ctx: Ro<RunContext>,
    input: Ro<TailInput>,
  ): Promise<InputTarget[]> {
    const targets: InputTarget[] = await ctx.tasks.map({
      items: input.paths ?? [],
      mapper: async (requested: string): Promise<InputTarget> => await TailHandler.resolveTarget(
        ctx,
        requested,
        input.follow ?? false,
      ),
      signal: ctx.signal,
    });
    if (targets.length > ZERO) {
      await ctx.permission.assert(targets.map(
        (target: Ro<InputTarget>): PermissionEntry => ({
          boundary: target.target.full,
          target: target.target,
        }),
      ));
    }
    return targets;
  }

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<TailInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    this.selector.assertOptions(input);
    const view: TailRange = this.selector.rangeFor(input);
    const paths: readonly string[] = input.paths ?? [];
    const targets: InputTarget[] = await TailHandler.resolveTargets(ctx, input);
    const output: Buffer[] = input.follow ?? false
      ? await this.follower.output(
        ctx,
        TailHandler.followTarget(targets),
        view,
      )
      : await this.readOutput(
        ctx,
        targets,
        view,
        io,
      );
    return this.results.text(Buffer.concat(output).toString('utf8'), { paths });
  }

  private async readOutput(
    ctx: Ro<RunContext>,
    targets: readonly InputTarget[],
    view: Ro<TailRange>,
    io: Ro<IO>,
  ): Promise<Buffer[]> {
    if (targets.length === ZERO) {
      const data: Buffer = await this.stream.collect(this.stream.inputStream([], io.stdin));
      return [this.slicer.slice(data, view)];
    }
    const header: boolean = this.selector.needsHeader(targets.length, view.input);
    const groups: Buffer[][] = await ctx.tasks.map({
      items: targets,
      mapper: async (target: Ro<InputTarget>): Promise<Buffer[]> => {
        const data: Buffer = await this.stream.collect(this.stream.readFiles([target.full]));
        const body: Buffer = this.slicer.slice(data, view);
        if (!header) {
          return [body];
        }
        return [
          Buffer.from(`==> ${target.requested} <==\n`, 'utf8'),
          body,
        ];
      },
      signal: ctx.signal,
    });
    return groups.flat();
  }
}
