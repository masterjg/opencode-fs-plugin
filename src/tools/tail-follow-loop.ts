import {
  HUNDRED,
  KIBIBYTE,
  NUMBER_10000,
  NUMBER_250,
  NUMBER_50,
  NUMBER_600000,
  ZERO,
} from '../core/numbers.js';
import type { Input, TailView } from './tail-follow.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { FileReadResult } from 'node:fs/promises';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import { setTimeout as sleep } from 'node:timers/promises';
import { tailBuffer } from './tail-follow-buffer.js';

export interface FollowOptions {
  readonly intervalMs: number;
  readonly maxBytes: number;
  readonly timeoutMs: number;
}

interface FollowState {
  readonly appended: number;
  readonly offset: number;
  readonly output: readonly Buffer[];
}

export interface FollowRun {
  readonly deadline: number;
  readonly full: string;
  readonly options: FollowOptions;
  readonly signal: AbortSignal;
  readonly view: TailView;
}

/** Clamps the follow options to their bounds. @param input - Tool input. @returns Effective follow options. */
export const followOptions = (input: DeepReadonly<Input>): FollowOptions => ({
  intervalMs: Math.min(NUMBER_10000, Math.max(NUMBER_50, input.intervalMs ?? NUMBER_250)),
  maxBytes: input.maxBytes ?? KIBIBYTE * KIBIBYTE,
  timeoutMs: Math.min(NUMBER_600000, Math.max(HUNDRED, input.timeoutMs ?? NUMBER_10000)),
});

/**
 * Decides whether the bounded window is still open.
 *
 * @param request - Follow target, options, state and cancellation.
 * @returns True while the bounded window is open.
 */
const shouldContinue = (request: DeepReadonly<FollowRun>, state: DeepReadonly<FollowState>): boolean => {
  const beforeDeadline: boolean = Date.now() < request.deadline;
  const open: boolean = !request.signal.aborted;
  return beforeDeadline && open && state.appended < request.options.maxBytes;
};

/**
 * Reads a byte range from a file.
 *
 * @param full - File path.
 * @param start - Start offset.
 * @param length - Number of bytes.
 * @returns Read bytes.
 */
const readRange = async (full: string, start: number, length: number): Promise<Buffer> => {
  const handle: Awaited<ReturnType<typeof fs.open>> = await fs.open(full, 'r');
  try {
    const buffer: Buffer<ArrayBuffer> = Buffer.alloc(Math.max(ZERO, length));
    const { bytesRead }: FileReadResult<Buffer<ArrayBuffer>> = await handle.read(
      buffer,
      ZERO,
      buffer.length,
      start,
    );
    return buffer.subarray(ZERO, bytesRead);
  } finally {
    await handle.close();
  }
};

/**
 * Collects newly appended bytes up to the global bound.
 *
 * @param request - Follow target, options, state and cancellation.
 * @param size - Current file size.
 * @returns Resolves once the new bytes are collected.
 */
const appendNew = async (
  request: DeepReadonly<FollowRun>,
  size: number,
  state: DeepReadonly<FollowState>,
): Promise<FollowState> => {
  const length: number = Math.min(size - state.offset, request.options.maxBytes - state.appended);
  const data: Buffer = await readRange(
    request.full,
    state.offset,
    length,
  );
  if (data.length === ZERO) {
    return state;
  }
  return {
    appended: state.appended + data.length,
    offset: state.offset + data.length,
    output: [...state.output, data],
  };
};

/** Waits for a timer or an abort. @param ms - Delay milliseconds. @param signal - Abort signal. */
const delay = async (ms: number, signal: DeepReadonly<AbortSignal>): Promise<void> => {
  await sleep(
    ms,
    NO_VALUE,
    { signal },
  ).catch((): undefined => NO_VALUE);
};

/**
 * Runs one follow poll cycle.
 *
 * @param request - Follow target, options, state and cancellation.
 * @returns Resolves after one poll cycle.
 */
const pollOnce = async (request: DeepReadonly<FollowRun>, state: DeepReadonly<FollowState>): Promise<FollowState> => {
  const stats: Awaited<ReturnType<typeof fs.stat>> | undefined = await fs
    .stat(request.full)
    .catch((): undefined => NO_VALUE);
  let next: FollowState = state;
  if (typeof stats === 'undefined') {
    next = { ...next, offset: ZERO };
  } else {
    if (stats.size < next.offset) {
      next = { ...next, offset: ZERO };
    }
    if (stats.size > next.offset) {
      next = await appendNew(
        request,
        stats.size,
        next,
      );
    }
  }
  await delay(request.options.intervalMs, request.signal);
  return next;
};

/**
 * Polls until the bounded follow window closes.
 *
 * @param request - Follow target, options, state and cancellation.
 * @param state - Latest collected follow state.
 * @returns Final follow state.
 */
const followLoop = async (request: DeepReadonly<FollowRun>, state: DeepReadonly<FollowState>): Promise<FollowState> => {
  if (!shouldContinue(request, state)) {
    return state;
  }
  const next: FollowState = await pollOnce(request, state);
  return await followLoop(request, next);
};

/**
 * Follows a file until the deadline or abort.
 *
 * @param request - Follow target, options, state and cancellation.
 * @returns Collected appended data.
 */
export const follow = async (request: DeepReadonly<FollowRun>): Promise<Buffer> => {
  if (request.signal.aborted) {
    return Buffer.alloc(ZERO);
  }
  const initial: Buffer | undefined = await fs.readFile(request.full).catch((): undefined => NO_VALUE);
  const state: FollowState
    = typeof initial === 'undefined'
      ? {
        appended: ZERO,
        offset: ZERO,
        output: [],
      }
      : {
        appended: ZERO,
        offset: initial.length,
        output: [tailBuffer(initial, request.view)],
      };
  const finalState: FollowState = await followLoop(request, state);
  return Buffer.concat([...finalState.output]);
};
