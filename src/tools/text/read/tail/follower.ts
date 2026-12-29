import { ByteUnits } from '@/core/byte-units.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Stats } from 'node:fs';
import type { BufferSlicer as TailBufferSlicer } from '@/tools/text/read/tail/buffer-slicer.js';
import type { Options as TailFollowOptions } from '@/tools/text/read/tail/follow/options.js';
import type { Run as TailFollowRun } from '@/tools/text/read/tail/follow/run.js';
import type { State as TailFollowState } from '@/tools/text/read/tail/follow/state.js';
import type { Input as TailInput } from '@/tools/text/read/tail/input.js';
import type { Range as TailRange } from '@/tools/text/read/tail/range.js';

const DEFAULT_INTERVAL_MS = 250;

const DEFAULT_TIMEOUT_MS = 10000;

const MAX_INTERVAL_MS = 10000;

const MAX_TIMEOUT_MS = 600000;

const MIN_INTERVAL_MS = 50;

const MIN_TIMEOUT_MS = 100;

/** Follows appended file data using bounded polling and a byte cap. */
export class Follower {
  private readonly buffer: TailBufferSlicer;

  private readonly bufferStartOffset: number = SequenceIndexes.first;

  public constructor(buffer: TailBufferSlicer) {
    this.buffer = buffer;
  }

  private static async delay(intervalMs: number, signal: Ro<AbortSignal>): Promise<void> {
    await sleep(
      intervalMs,
      NO_VALUE,
      { signal },
    ).catch((): undefined => NO_VALUE);
  }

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

  private static shouldContinue(
    run: Ro<TailFollowRun>,
    state: Ro<TailFollowState>,
  ): boolean {
    return run.runtime.now() < run.deadline
      && !run.signal.aborted
      && state.appended < run.options.maxBytes;
  }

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

  private async appendNew(
    run: Ro<TailFollowRun>,
    size: number,
    state: Ro<TailFollowState>,
  ): Promise<TailFollowState> {
    const length: number = Math.min(
      size - state.offset,
      run.options.maxBytes - state.appended,
    );

    const data: Buffer = await this.readRange(
      run,
      state.offset,
      length,
    );
    return {
      appended: state.appended + data.length,
      offset: state.offset + data.length,
      output: [...state.output, data],
    };
  }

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

    const finalState: TailFollowState = await this.loop({
      deadline,
      full,
      options,
      runtime: ctx.runtime,
      signal: ctx.signal,
      view,
    }, state);
    return Buffer.concat([...finalState.output]);
  }

  private async loop(
    run: Ro<TailFollowRun>,
    state: Ro<TailFollowState>,
  ): Promise<TailFollowState> {
    if (!Follower.shouldContinue(run, state)) {
      return { ...state };
    }
    const next: TailFollowState = await this.pollOnce(run, state);
    return await this.loop(run, next);
  }

  private async pollOnce(
    run: Ro<TailFollowRun>,
    state: Ro<TailFollowState>,
  ): Promise<TailFollowState> {
    const stats: Stats | undefined = await run.runtime.fs
      .stat(run.full)
      .catch((): undefined => NO_VALUE);
    let next: TailFollowState = { ...state };
    if (typeof stats === 'undefined') {
      next = { ...next, offset: CollectionSizes.empty };
    } else {
      if (stats.size < next.offset) {
        next = { ...next, offset: CollectionSizes.empty };
      }
      if (stats.size > next.offset) {
        next = await this.appendNew(
          run,
          stats.size,
          next,
        );
      }
    }
    await Follower.delay(run.options.intervalMs, run.signal);
    return next;
  }

  private async readRange(
    run: Ro<TailFollowRun>,
    start: number,
    length: number,
  ): Promise<Buffer> {
    const handle = await run.runtime.fs.open(run.full, 'r');
    try {
      const buffer: Buffer = Buffer.alloc(Math.max(CollectionSizes.empty, length));

      const { bytesRead } = await handle.read(
        buffer,
        this.bufferStartOffset,
        buffer.length,
        start,
      );
      return buffer.subarray(this.bufferStartOffset, bytesRead);
    } finally {
      await handle.close();
    }
  }
}
