import { errorSupport } from '@support/error-support.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Wait as JobWait } from '@/core/jobs/waiting/wait.js';
import { RecordingCounts } from '@support/recording-counts.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { TimeUnits } from '@/core/time-units.js';

const SECOND_RENAME_ATTEMPT = 2;

interface Hold {
  readonly promise: Promise<RenderedResult>;
  readonly release: (value: RenderedResult) => void;
}

const okResult: RenderedResult = {
  content: 'ok',
  metadata: { ok: true },
};

/**
 * Creates the gate.
 *
 * @returns The resulting value.
 */
const createGate = (): PromiseWithResolvers<boolean> => Promise.withResolvers<boolean>();

/**
 * Handles the hold operation.
 *
 * @returns The resulting value.
 */
const hold = (): Hold => {
  const gate: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
  return { promise: gate.promise, release: gate.resolve };
};

/**
 * Handles the immediate task operation.
 *
 * @returns The resulting value.
 */
const immediateTask = async function immediateTask(): Promise<RenderedResult> {
  return await Promise.resolve(okResult);
};

/**
 * Handles the immediate operation.
 *
 * @returns The resulting value.
 */
const immediate = (): () => Promise<RenderedResult> => immediateTask;

/**
 * Handles the failing operation.
 *
 * @param message The message input.
 * @returns The resulting value.
 */
const failing = (message: string): () => Promise<RenderedResult> => async (): Promise<RenderedResult> => {
  await Promise.resolve();
  throw new Error(message);
};

/**
 * Handles the watch abort operation.
 *
 * @param signal The signal input.
 * @param handler The handler input.
 */
const watchAbort = (signal: Ro<AbortSignal>, handler: () => void): void => {
  signal.addEventListener(
    'abort',
    handler,
    { once: true },
  );
};

/**
 * Handles the abort on signal operation.
 *
 * @param signal The signal input.
 * @param message The message input.
 * @returns The resulting value.
 */
const abortOnSignal = async function abortOnSignal(
  signal: Ro<AbortSignal>,
  message: string,
): Promise<RenderedResult> {
  const gate: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
  watchAbort(signal, (): void => {
    gate.reject(new Error(message));
  });
  return await gate.promise;
};

/**
 * Resolves the on abort.
 *
 * @param value The value input.
 * @returns The resulting value.
 */
const resolveOnAbort = (
  value: Ro<RenderedResult>,
): (signal: Ro<AbortSignal>) => Promise<RenderedResult> => async (signal: Ro<AbortSignal>): Promise<RenderedResult> => {
  const gate: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
  watchAbort(signal, (): void => {
    gate.resolve(value);
  });
  return await gate.promise;
};

/**
 * Handles the sleep operation.
 *
 * @param runtime The runtime input.
 * @param ms The ms input.
 */
const sleep = async function sleep(runtime: Ro<Runtime>, ms: number): Promise<void> {
  await new Promise<void>((resolve: () => void): void => {
    runtime.setTimeout(resolve, ms);
  });
};

/**
 * Handles the rename on operation.
 *
 * @param attempt The attempt input.
 * @param action The action input.
 * @returns The resulting value.
 */
const renameOn = (
  attempt: number,
  action: () => Promise<void>,
): (runtime: Ro<Runtime>) => Readonly<Record<string, unknown>> => {
  let renames: number = RecordingCounts.initial;
  return (runtime: Ro<Runtime>): Readonly<Record<string, unknown>> => ({
    /**
     * Handles the rename operation.
     *
     * @param from The from input.
     * @param to The to input.
     */
    rename: async (from: string, to: string): Promise<void> => {
      renames += RecordingCounts.perEvent;
      if (renames === attempt) {
        await action();
      }
      await runtime.fs.rename(from, to);
    },
  });
};

/**
 * Handles the rename on second operation.
 *
 * @param action The action input.
 * @returns The resulting value.
 */
const renameOnSecond = (
  action: () => Promise<void>,
): (runtime: Ro<Runtime>) => Readonly<Record<string, unknown>> => renameOn(SECOND_RENAME_ATTEMPT, action);

/**
 * Handles the settle operation.
 *
 * @param manager The manager input.
 * @param tool The tool input.
 * @param timeoutMs The timeout ms input.
 * @returns The resulting value.
 */
const settle = async function settle(
  manager: Ro<JobManager>,
  tool: string,
  timeoutMs: number = TimeUnits.millisecondsPerSecond,
): Promise<JobWait> {
  const job = await manager.start(tool, immediate());
  return await manager.wait(job.id, timeoutMs);
};

/**
 * Shared background job body, timing, abort, and fault-injection helpers.
 */
export const taskSupport = {
  abortOnSignal,
  codedError: errorSupport.codedError,
  failing,
  failingFs: errorSupport.failingFs,
  gate: createGate,
  hold,
  immediate,
  ok: okResult,
  renameOn,
  renameOnSecond,
  resolveOnAbort,
  settle,
  sleep,
};
