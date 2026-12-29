import { errorSupport } from '@support/error-support.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Wait as JobWait } from '@/core/jobs/waiting/wait.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { THOUSAND } from '@/core/support/numbers/values/thousand.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

interface Hold {
  readonly promise: Promise<RenderedResult>;
  readonly release: (value: RenderedResult) => void;
}

const okResult: RenderedResult = {
  content: 'ok',
  metadata: { ok: true },
};

const createGate = (): PromiseWithResolvers<boolean> => Promise.withResolvers<boolean>();

const hold = (): Hold => {
  const gate: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
  return { promise: gate.promise, release: gate.resolve };
};

const immediateTask = async function immediateTask(): Promise<RenderedResult> {
  return await Promise.resolve(okResult);
};

const immediate = (): () => Promise<RenderedResult> => immediateTask;

const failing = (message: string): () => Promise<RenderedResult> => async (): Promise<RenderedResult> => {
  await Promise.resolve();
  throw new Error(message);
};

const watchAbort = (signal: Ro<AbortSignal>, handler: () => void): void => {
  signal.addEventListener(
    'abort',
    handler,
    { once: true },
  );
};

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

const resolveOnAbort = (
  value: Ro<RenderedResult>,
): (signal: Ro<AbortSignal>) => Promise<RenderedResult> => async (signal: Ro<AbortSignal>): Promise<RenderedResult> => {
  const gate: PromiseWithResolvers<RenderedResult> = Promise.withResolvers<RenderedResult>();
  watchAbort(signal, (): void => {
    gate.resolve(value);
  });
  return await gate.promise;
};

const sleep = async function sleep(runtime: Ro<Runtime>, ms: number): Promise<void> {
  await new Promise<void>((resolve: () => void): void => {
    runtime.setTimeout(resolve, ms);
  });
};

const renameOn = (
  attempt: number,
  action: () => Promise<void>,
): (runtime: Ro<Runtime>) => Readonly<Record<string, unknown>> => {
  let renames: number = ZERO;
  return (runtime: Ro<Runtime>): Readonly<Record<string, unknown>> => ({
    rename: async (from: string, to: string): Promise<void> => {
      renames += ONE;
      if (renames === attempt) {
        await action();
      }
      await runtime.fs.rename(from, to);
    },
  });
};

const renameOnSecond = (
  action: () => Promise<void>,
): (runtime: Ro<Runtime>) => Readonly<Record<string, unknown>> => renameOn(TWO, action);

const settle = async function settle(
  manager: Ro<JobManager>,
  tool: string,
  timeoutMs: number = THOUSAND,
): Promise<JobWait> {
  const job = await manager.start(tool, immediate());
  return await manager.wait(job.id, timeoutMs);
};

/** Shared background job body, timing, abort, and fault-injection helpers. */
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
