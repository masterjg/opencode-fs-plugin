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
import type { FileReadResult } from 'node:fs/promises';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import type { Ro } from '../core/readonly.js';
import { setTimeout as sleep } from 'node:timers/promises';
import { tailBuffer } from './tail-follow-buffer.js';
export type FollowOptions = { readonly intervalMs: number; readonly maxBytes: number }
  & { readonly timeoutMs: number };
type FollowState = { readonly appended: number; readonly offset: number }
  & { readonly output: readonly Buffer[] };
export type FollowRun = { readonly deadline: number; readonly full: string }
  & { readonly options: FollowOptions; readonly signal: AbortSignal }
  & { readonly view: TailView };
export const followOptions = (input: Ro<Input>): FollowOptions => ({
  intervalMs: Math.min(NUMBER_10000, Math.max(NUMBER_50, input.intervalMs ?? NUMBER_250)),
  maxBytes: input.maxBytes ?? KIBIBYTE * KIBIBYTE,
  timeoutMs: Math.min(NUMBER_600000, Math.max(HUNDRED, input.timeoutMs ?? NUMBER_10000)),
});
const shouldContinue = (request: Ro<FollowRun>, state: Ro<FollowState>): boolean => {
  const beforeDeadline: boolean = Date.now() < request.deadline;
  const open: boolean = !request.signal.aborted;
  return beforeDeadline && open && state.appended < request.options.maxBytes;
};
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
const appendNew = async (request: Ro<FollowRun>, size: number, state: Ro<FollowState>): Promise<FollowState> => {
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
    ...{ appended: state.appended + data.length, offset: state.offset + data.length },
    ...{ output: [...state.output, data] },
  };
};
const delay = async (ms: Extract<number, number>, signal: Ro<AbortSignal>): Promise<void> => {
  await sleep(
    ms,
    NO_VALUE,
    { signal },
  ).catch((): Exclude<Extract<Exclude<Extract<undefined, unknown>, never>, unknown>, never> => NO_VALUE);
};
const pollOnce = async (request: Ro<FollowRun>, state: Ro<FollowState>): Promise<FollowState> => {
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
const followLoop = async (request: Ro<FollowRun>, state: Ro<FollowState>): Promise<FollowState> => {
  if (!shouldContinue(request, state)) {
    return state;
  }
  const next: FollowState = await pollOnce(request, state);
  return await followLoop(request, next);
};
export const follow = async (request: Ro<FollowRun>): Promise<Buffer> => {
  if (request.signal.aborted) {
    return Buffer.alloc(ZERO);
  }
  const initial: Buffer | undefined = await fs.readFile(request.full).catch((): undefined => NO_VALUE);
  const state: FollowState
    = typeof initial === 'undefined'
      ? { ...{ appended: ZERO, offset: ZERO }, ...{ output: [] } }
      : { ...{ appended: ZERO, offset: initial.length }, ...{ output: [tailBuffer(initial, request.view)] } };
  const finalState: FollowState = await followLoop(request, state);
  return Buffer.concat([...finalState.output]);
};
