import type { Watch as AbortWatch } from '@/core/runtime/abort/watch.js';
import type { IsAborted } from '@/tools/system/command/guards/is-aborted.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Creates an abort watch that records abort state and notifies once.
 */
export class CreateAbortWatch {
  private readonly aborts: IsAborted;

  /**
   * Creates the create abort watch instance.
   *
   * @param aborts The aborts input.
   */
  public constructor(aborts: IsAborted) {
    this.aborts = aborts;
  }

  /**
   * Handles the watch operation.
   *
   * @param ctx The ctx input.
   * @param onAbort The on abort input.
   * @returns The resulting value.
   */
  public watch(ctx: Ro<RunContext>, onAbort: () => void): AbortWatch {
    let aborted: boolean = this.aborts.isAborted(ctx.signal);

    /**
     * Handles the listener operation.
     */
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
      /**
       * Handles the aborted operation.
       *
       * @returns The resulting value.
       */
      aborted: (): boolean => aborted,

      /**
       * Stops the configured value.
       */
      stop: (): void => {
        ctx.signal.removeEventListener('abort', listener);
      },
    };
  }
}
