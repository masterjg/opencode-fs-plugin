import { expect } from 'vitest';
import type { PendingAskTracker } from '@/core/runtime/abort/pending-ask-tracker.js';
import type { Ro } from '@/core/readonly/ro.js';

interface DeferredAsk {
  readonly promise: Promise<void>;
  readonly release: () => void;
}

interface HeldAsk {
  readonly ask: DeferredAsk;
  readonly pending: Promise<void>;
}

/**
 * Builds one manually released ask promise.
 *
 * @returns The resulting value.
 */
const deferredAsk = function deferredAsk(): DeferredAsk {
  const box: { release: () => void } = {
    /**
     * Placeholder release replaced by the promise executor.
     */
    release: (): void => {
      expect(box.release).toBeDefined();
    },
  };
  const promise: Promise<void> = new Promise<void>((resolve: () => void): void => {
    box.release = resolve;
  });
  return {
    promise,

    /**
     * Releases the deferred ask.
     */
    release: (): void => {
      box.release();
    },
  };
};

/**
 * Starts one tracked ask held until its deferred release is called.
 *
 * @param tracker The tracker input.
 * @returns The resulting value.
 */
const heldAsk = function heldAsk(tracker: Ro<PendingAskTracker>): HeldAsk {
  const ask = deferredAsk();
  const pending: Promise<void> = tracker.run(async (): Promise<void> => {
    await ask.promise;
  });
  return { ask, pending };
};

/**
 * Shared permission-ask fixtures for deadline and tracker tests.
 */
export const askFixtures = {
  deferredAsk,
  heldAsk,
};
