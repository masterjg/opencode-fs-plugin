import { CollectionSizes } from '@/core/collection-sizes.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Stats } from 'node:fs';
import type { Run as TailFollowRun } from '@/tools/text/read/tail/follow/run.js';
import type { State as TailFollowState } from '@/tools/text/read/tail/follow/state.js';

/**
 * Polls appended file data using bounded intervals and a byte cap.
 */
export class FollowPoller {
  private readonly bufferStartOffset: number = SequenceIndexes.first;

  /**
   * Handles the delay operation.
   *
   * @param intervalMs The interval ms input.
   * @param signal The signal input.
   */
  private static async delay(intervalMs: number, signal: Ro<AbortSignal>): Promise<void> {
    await sleep(
      intervalMs,
      NO_VALUE,
      { signal },
    ).catch((): undefined => NO_VALUE);
  }

  /**
   * Handles the should continue operation.
   *
   * @param run The run input.
   * @param state The state input.
   * @returns The resulting value.
   */
  private static shouldContinue(
    run: Ro<TailFollowRun>,
    state: Ro<TailFollowState>,
  ): boolean {
    return run.runtime.now() < run.deadline
      && !run.signal.aborted
      && state.appended < run.options.maxBytes;
  }

  /**
   * Handles the loop operation.
   *
   * @param run The run input.
   * @param state The state input.
   * @returns The resulting value.
   */
  public async loop(
    run: Ro<TailFollowRun>,
    state: Ro<TailFollowState>,
  ): Promise<TailFollowState> {
    if (!FollowPoller.shouldContinue(run, state)) {
      return { ...state };
    }
    const next: TailFollowState = await this.pollOnce(run, state);
    return await this.loop(run, next);
  }

  /**
   * Appends the new.
   *
   * @param run The run input.
   * @param size The size input.
   * @param state The state input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the poll once operation.
   *
   * @param run The run input.
   * @param state The state input.
   * @returns The resulting value.
   */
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
    await FollowPoller.delay(run.options.intervalMs, run.signal);
    return next;
  }

  /**
   * Reads the range.
   *
   * @param run The run input.
   * @param start The start input.
   * @param length The length input.
   * @returns The resulting value.
   */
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
