import type { AbortDetector } from './abort-detector.js';
import type { AbortWatch } from './abort-watch.js';
import type { AbortWatchFactory } from './abort-watch-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Creates an abort watch that records abort state and notifies once. */
export class CreateAbortWatch implements AbortWatchFactory {
  private readonly aborts: Ro<AbortDetector>;

  public constructor(aborts: Ro<AbortDetector>) {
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
