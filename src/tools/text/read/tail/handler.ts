import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { BufferSlicer as TailBufferSlicer } from '@/tools/text/read/tail/buffer-slicer.js';
import { Follower as TailFollower } from '@/tools/text/read/tail/follower.js';
import type { Input as TailInput } from '@/tools/text/read/tail/input.js';
import type { Range as TailRange } from '@/tools/text/read/tail/range.js';
import { RangeSelector as TailRangeSelector } from '@/tools/text/read/tail/range-selector.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Executes tail calls over resolved files or stdin, including bounded follow mode.
 */
export class Handler extends TextToolHandler<TailInput> implements ToolHandler<TailInput> {
  private readonly follower: TailFollower = new TailFollower(new TailBufferSlicer());

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly selector: TailRangeSelector = new TailRangeSelector();

  private readonly slicer: TailBufferSlicer = new TailBufferSlicer();

  /**
   * Handles the follow target operation.
   *
   * @param targets The targets input.
   * @returns The resulting value.
   */
  private static followTarget(targets: readonly InputTarget[]): InputTarget {
    const [target] = targets;
    if (typeof target === 'undefined' || targets.length !== CollectionSizes.single) {
      throw new FsError('follow requires exactly one file.', 'invalid');
    }
    return target;
  }

  /**
   * Resolves the target.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @param allowMissing The allow missing input.
   * @returns The resulting value.
   */
  private static async resolveTarget(
    ctx: Ro<RunContext>,
    requested: string,
    allowMissing: boolean,
  ): Promise<InputTarget> {
    let target: ResolvedTarget;
    try {
      target = await ctx.sandbox.resolveFollow(requested);
    } catch (error: unknown) {
      if (!allowMissing || !FsError.is(error) || error.code !== 'not-found') {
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

  /**
   * Resolves the targets.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static async resolveTargets(
    ctx: Ro<RunContext>,
    input: Ro<TailInput>,
  ): Promise<InputTarget[]> {
    const targets: InputTarget[] = await ctx.tasks.map({
      items: input.paths ?? [],

      /**
       * Handles the mapper operation.
       *
       * @param requested The requested input.
       * @returns The resulting value.
       */
      mapper: async (requested: string): Promise<InputTarget> => await Handler.resolveTarget(
        ctx,
        requested,
        input.follow ?? false,
      ),
      signal: ctx.signal,
    });
    if (targets.length > CollectionSizes.empty) {
      await ctx.permission.assert(targets.map(
        (target: Ro<InputTarget>): PermissionEntry => ({
          boundary: target.target.full,
          target: target.target,
        }),
      ));
    }
    return targets;
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<TailInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    this.selector.assertOptions(input);
    const view: TailRange = this.selector.rangeFor(input);
    const paths: readonly string[] = input.paths ?? [];
    const targets: InputTarget[] = await Handler.resolveTargets(ctx, input);
    const output: Buffer[] = input.follow ?? false
      ? await this.follower.output(
        ctx,
        Handler.followTarget(targets),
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

  /**
   * Reads the output.
   *
   * @param ctx The ctx input.
   * @param targets The targets input.
   * @param view The view input.
   * @param io The io input.
   * @returns The resulting value.
   */
  private async readOutput(
    ctx: Ro<RunContext>,
    targets: readonly InputTarget[],
    view: Ro<TailRange>,
    io: Ro<IO>,
  ): Promise<Buffer[]> {
    if (targets.length === CollectionSizes.empty) {
      return [await this.readStdin(io, view)];
    }
    const header: boolean = this.selector.needsHeader(targets.length, view.input);
    return await this.mapTargetData(
      ctx,
      targets,
      header,
      async (stream: Ro<AsyncIterable<Buffer>>): Promise<Buffer> => this.slicer.slice(
        await this.inputs.stream.collect(stream),
        view,
      ),
    );
  }

  /**
   * Reads the stdin.
   *
   * @param io The io input.
   * @param view The view input.
   * @returns The resulting value.
   */
  private async readStdin(io: Ro<IO>, view: Ro<TailRange>): Promise<Buffer> {
    const data: Buffer = await this.inputs.stream.collect(
      this.inputs.stream.inputStream([], io.stdin),
    );
    return this.slicer.slice(data, view);
  }
}
