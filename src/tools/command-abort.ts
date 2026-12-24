import type { Ctx } from '../core/types.js';
import { isAborted } from './command-cage.js';

export interface AbortWatch {
  readonly aborted: () => boolean;
  readonly stop: () => void;
}
export const startAbortWatch = (ctx: Ctx, onAbort: () => void): AbortWatch => {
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
