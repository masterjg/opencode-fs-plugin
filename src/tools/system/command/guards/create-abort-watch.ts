import type { Watch as AbortWatch } from '@/core/runtime/abort/watch.js';
import type { IsAborted } from '@/tools/system/command/guards/is-aborted.js';

import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Creates an abort watch that records abort state and notifies once. */
export class CreateAbortWatch {
  private readonly aborts: IsAborted;

  public constructor(aborts: IsAborted) {
    this.aborts = aborts;
  }

  public watch(ctx: Ro<RunContext>, onAbort: () => void): AbortWatch {
    let aborted: boolean = this.aborts.isAborted(ctx.signal);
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
  }
}
