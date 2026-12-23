import type { DeepReadonly } from '../core/readonly.js';
import { isAborted } from './command-cage.js';
import type { RunContext } from '../core/types.js';

export interface AbortWatch {
  readonly aborted: () => boolean;
  readonly stop: () => void;
}

/**
 * Watches for an upcoming abort signal.
 *
 * @param ctx - Run context.
 * @param onAbort - Abort callback.
 * @returns The watch helpers.
 */
export const startAbortWatch = (
  ctx: DeepReadonly<RunContext>,
  onAbort: () => void,
): AbortWatch => {
  let aborted: boolean = isAborted(ctx.signal);
  const listener: () => void = (): void => {
    aborted = true;
    onAbort();
  };
  ctx.signal.addEventListener(
    'abort',
    listener,
    { once: true },
  );
  return {
    aborted: (): boolean => aborted,
    stop: (): void => {
      ctx.signal.removeEventListener('abort', listener);
    },
  };
};
