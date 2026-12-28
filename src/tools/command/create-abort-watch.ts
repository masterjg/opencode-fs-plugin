import type { AbortDetecting } from '../../core/runtime/abort/abort-detecting.js';
import type { AbortWatch } from '../../core/runtime/abort/abort-watch.js';
import type { AbortWatching } from '../../core/runtime/abort/abort-watching.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Creates an abort watch that records abort state and notifies once. */
export class CreateAbortWatch implements AbortWatching {
  private readonly aborts: Ro<AbortDetecting>;

  public constructor(aborts: Ro<AbortDetecting>) {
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
