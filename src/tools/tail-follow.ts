import {
  HUNDRED,
  KIBIBYTE,
  NUMBER_10000,
  NUMBER_250,
  NUMBER_50,
  NUMBER_600000,
  ONE,
  ZERO,
} from '../core/numbers.js';
import { closedObject } from '../core/text-tool.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { FileReadResult } from 'node:fs/promises';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import type { RunContext } from '../core/types.js';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Static } from '@sinclair/typebox';
import { timeoutMsField } from '../core/schema-fields.js';
import { typebox } from '../core/typebox.js';

export const inputSchema = closedObject({
  bytes: typebox.optional(typebox.integer({ description: 'Number of bytes from the end (`-c`).', minimum: ONE })),
  follow: typebox.optional(typebox.boolean({ description: 'Follow appended data for a bounded interval (`-f`).' })),
  fromStart: typebox.optional(typebox.boolean({ description: 'Treat lines as a 1-based starting line (`-n +N`).' })),
  intervalMs: typebox.optional(
    typebox.integer({
      description: 'Follow poll interval. Default: 250.',
      maximum: NUMBER_10000,
      minimum: NUMBER_50,
    }),
  ),
  lines: typebox.optional(typebox.integer({ description: 'Number of lines. Default: 10 (`-n`).', minimum: ONE })),
  maxBytes: typebox.optional(
    typebox.integer({ description: 'Maximum appended bytes to return. Default: 1048576.', minimum: ONE }),
  ),
  paths: typebox.optional(
    typebox.array(typebox.string({ minLength: ONE }), { description: 'Files to read. Omit to read stdin.' }),
  ),
  quiet: typebox.optional(typebox.boolean({ description: 'Never print file headers (`-q`).' })),
  timeoutMs: timeoutMsField('Follow duration. Default: 10000.'),
  verbose: typebox.optional(typebox.boolean({ description: 'Always print file headers (`-v`).' })),
});
export type Input = Static<typeof inputSchema>;
interface FollowOptions {
  readonly intervalMs: number;
  readonly maxBytes: number;
  readonly timeoutMs: number;
}
export interface TailView {
  readonly count: number;
  readonly input: DeepReadonly<Input>;
}
interface FollowState {
  readonly appended: number;
  readonly offset: number;
  readonly output: readonly Buffer[];
}
interface FollowRun {
  readonly deadline: number;
  readonly full: string;
  readonly options: FollowOptions;
  readonly signal: AbortSignal;
  readonly view: TailView;
}

/** Clamps the follow options to their bounds. @param input - Tool input. @returns Effective follow options. */
const followOptions = (input: DeepReadonly<Input>): FollowOptions => ({
  intervalMs: Math.min(NUMBER_10000, Math.max(NUMBER_50, input.intervalMs ?? NUMBER_250)),
  maxBytes: input.maxBytes ?? KIBIBYTE * KIBIBYTE,
  timeoutMs: Math.min(NUMBER_600000, Math.max(HUNDRED, input.timeoutMs ?? NUMBER_10000)),
});

/** Decides whether the bounded window is still open. @param request - Follow target, options, state and cancellation. @returns True while the bounded window is open. */
const shouldContinue = (request: DeepReadonly<FollowRun>, state: DeepReadonly<FollowState>): boolean =>
  Date.now() < request.deadline && !request.signal.aborted && state.appended < request.options.maxBytes;

/** Reads a byte range from a file. @param full - File path. @param start - Start offset. @param length - Number of bytes. @returns Read bytes. */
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

/** Collects newly appended bytes up to the global bound. @param request - Follow target, options, state and cancellation. @param size - Current file size. @returns Resolves once the new bytes are collected. */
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

/** Runs one follow poll cycle. @param request - Follow target, options, state and cancellation. @returns Resolves after one poll cycle. */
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

/** Selects the requested trailing lines or bytes. @param data - Input bytes. @param view - Output settings. @returns Selected bytes. */
export const tailBuffer = (data: DeepReadonly<Buffer>, view: DeepReadonly<TailView>): Buffer => {
  const { count, input } = view;
  if (typeof input.bytes !== 'undefined') {
    return data.subarray(Math.max(ZERO, data.length - count));
  }
  const text: string = data.toString('utf8');
  const trailing: boolean = text.endsWith('\n');
  const parts: string[] = text.split('\n');
  if (trailing) {
    parts.pop();
  }
  const slice: string[]
    = input.fromStart ?? false ? parts.slice(count - ONE) : parts.slice(Math.max(ZERO, parts.length - count));
  return Buffer.from(slice.join('\n') + (trailing ? '\n' : ''), 'utf8');
};

/** Polls until the bounded follow window closes. @param request - Follow target, options, state and cancellation. @param state - Latest collected follow state. @returns Final follow state. */
const followLoop = async (request: DeepReadonly<FollowRun>, state: DeepReadonly<FollowState>): Promise<FollowState> => {
  if (!shouldContinue(request, state)) {
    return state;
  }
  const next: FollowState = await pollOnce(request, state);
  return await followLoop(request, next);
};

/** Follows a file until the deadline or abort. @param request - Follow target, options, state and cancellation. @returns Collected appended data. */
const follow = async (request: DeepReadonly<FollowRun>): Promise<Buffer> => {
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

/** Renders the follow-mode headers and appended data. @param ctx - Run context. @param target - Resolved follow target. @param view - Output settings. @returns Rendered headers and appended data. */
export const followOutput = async (
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<{ readonly full: string; readonly requested: string }>,
  view: DeepReadonly<TailView>,
): Promise<Buffer[]> => {
  const output: Buffer[] = [];
  const options: FollowOptions = followOptions(view.input);
  if (!(view.input.quiet ?? false) && (view.input.verbose ?? false)) {
    output.push(Buffer.from(`==> ${target.requested} <==\n`));
  }
  output.push(
    await follow({
      deadline: Date.now() + options.timeoutMs,
      full: target.full,
      options,
      signal: ctx.signal,
      view,
    }),
  );
  return output;
};
