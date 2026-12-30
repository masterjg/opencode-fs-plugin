import { ByteUnits } from '@/core/byte-units.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FollowPoller } from '@/tools/text/read/tail/follow-poller.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { BufferSlicer as TailBufferSlicer } from '@/tools/text/read/tail/buffer-slicer.js';
import type { Options as TailFollowOptions } from '@/tools/text/read/tail/follow/options.js';
import type { State as TailFollowState } from '@/tools/text/read/tail/follow/state.js';
import type { Input as TailInput } from '@/tools/text/read/tail/input.js';
import type { Range as TailRange } from '@/tools/text/read/tail/range.js';

const DEFAULT_INTERVAL_MS = 250;

const DEFAULT_TIMEOUT_MS = 10000;

const MAX_INTERVAL_MS = 10000;

const MAX_TIMEOUT_MS = 600000;

const MIN_INTERVAL_MS = 50;

const MIN_TIMEOUT_MS = 100;

/**
 * Follows appended file data using bounded polling and a byte cap.
 */
export class Follower {
  private readonly buffer: TailBufferSlicer;

  private readonly poller: FollowPoller = new FollowPoller();

  /**
   * Creates the follower instance.
   *
   * @param buffer The buffer input.
   */
  public constructor(buffer: TailBufferSlicer) {
    this.buffer = buffer;
  }

  /**
   * Handles the options for operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static optionsFor(input: Ro<TailInput>): TailFollowOptions {
    return {
      intervalMs: Math.min(
        MAX_INTERVAL_MS,
        Math.max(MIN_INTERVAL_MS, input.intervalMs ?? DEFAULT_INTERVAL_MS),
      ),
      maxBytes: input.maxBytes ?? ByteUnits.bytesPerMebibyte,
      timeoutMs: Math.min(
        MAX_TIMEOUT_MS,
        Math.max(MIN_TIMEOUT_MS, input.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      ),
    };
  }

  /**
   * Handles the output operation.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @param view The view input.
   * @returns The resulting value.
   */
  public async output(
    ctx: Ro<RunContext>,
    target: Ro<InputTarget>,
    view: Ro<TailRange>,
  ): Promise<Buffer[]> {
    const output: Buffer[] = [];
    if (!(view.input.quiet ?? false) && (view.input.verbose ?? false)) {
      output.push(Buffer.from(`==> ${target.requested} <==\n`, 'utf8'));
    }
    output.push(await this.follow(
      ctx,
      target.full,
      view,
    ));
    return output;
  }

  /**
   * Handles the follow operation.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @param view The view input.
   * @returns The resulting value.
   */
  private async follow(ctx: Ro<RunContext>, full: string, view: Ro<TailRange>): Promise<Buffer> {
    const options: TailFollowOptions = Follower.optionsFor(view.input);
    if (ctx.signal.aborted) {
      return Buffer.alloc(CollectionSizes.empty);
    }
    const deadline: number = ctx.runtime.now() + options.timeoutMs;
    const initial: Buffer | undefined = await ctx.runtime.fs
      .readFile(full)
      .catch((): undefined => NO_VALUE);
    const state: TailFollowState = typeof initial === 'undefined'
      ? {
        appended: CollectionSizes.empty,
        offset: CollectionSizes.empty,
        output: [],
      }
      : {
        appended: CollectionSizes.empty,
        offset: initial.length,
        output: [this.buffer.slice(initial, view)],
      };
    const finalState: TailFollowState = await this.poller.loop({
      deadline,
      full,
      options,
      runtime: ctx.runtime,
      signal: ctx.signal,
      view,
    }, state);
    return Buffer.concat([...finalState.output]);
  }
}
