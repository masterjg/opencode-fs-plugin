import { expect, it } from 'vitest';
import { AbortPromise } from '@/core/runtime/abort/abort-promise.js';
import { askFixtures } from '@support/runtime/ask-fixtures.js';
import { PausableDeadline } from '@/core/runtime/abort/pausable-deadline.js';
import { PendingAskTracker } from '@/core/runtime/abort/pending-ask-tracker.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { taskSupport } from '@support/jobs/task-support.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

const BUDGET_MS = 10;

const HOLD_MS = 40;

/**
 * Builds a deadline with the shared test budget bound to the tracker.
 *
 * @param runtime The runtime input.
 * @param tracker The tracker input.
 * @returns The resulting value.
 */
const trackedDeadline = function trackedDeadline(
  runtime: Ro<Runtime>,
  tracker: Ro<PendingAskTracker>,
): PausableDeadline {
  return new PausableDeadline(
    runtime,
    BUDGET_MS,
    tracker,
  );
};

/**
 * Releases the held ask and waits for the deadline to expire afterwards.
 *
 * @param held The held input.
 * @param deadline The deadline input.
 */
const releaseAndExpectExpiry = async function releaseAndExpectExpiry(
  held: ReturnType<typeof askFixtures.heldAsk>,
  deadline: Ro<PausableDeadline>,
): Promise<void> {
  const expiry: Promise<void> = AbortPromise.wait(deadline.signal);
  held.ask.release();
  await held.pending;
  await expiry;
  expect(deadline.signal.aborted).toBe(true);
  deadline.dispose();
};

/**
 * Asserts the deadline stays paused during the hold, then expires on release.
 *
 * @param runtime The runtime input.
 * @param deadline The deadline input.
 * @param held The held input.
 */
const expectPausedThenExpiry = async function expectPausedThenExpiry(
  runtime: Ro<Runtime>,
  deadline: Ro<PausableDeadline>,
  held: ReturnType<typeof askFixtures.heldAsk>,
): Promise<void> {
  await taskSupport.sleep(runtime, HOLD_MS);
  expect(deadline.signal.aborted).toBe(false);
  await releaseAndExpectExpiry(held, deadline);
};

it('expires after the budget when nothing is asking', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const deadline = new PausableDeadline(runtime, BUDGET_MS);
    expect(deadline.signal.aborted).toBe(false);
    await AbortPromise.wait(deadline.signal);
    expect(deadline.signal.aborted).toBe(true);
    deadline.dispose();
  });
});

it('pauses while an ask is pending and resumes afterwards', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const tracker = new PendingAskTracker();
    const deadline = trackedDeadline(runtime, tracker);
    const held = askFixtures.heldAsk(tracker);
    await expectPausedThenExpiry(
      runtime,
      deadline,
      held,
    );
  });
});

it('stays paused when created while an ask is already pending', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const tracker = new PendingAskTracker();
    const held = askFixtures.heldAsk(tracker);
    const deadline = trackedDeadline(runtime, tracker);
    await expectPausedThenExpiry(
      runtime,
      deadline,
      held,
    );
  });
});

it('does not revive after expiry when asks start and settle', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    expect(runtime).toBeDefined();
    const tracker = new PendingAskTracker();
    const deadline = trackedDeadline(runtime, tracker);
    expect(tracker.asking).toBe(false);
    await AbortPromise.wait(deadline.signal);
    await tracker.run(async (): Promise<void> => {
      await Promise.resolve();
    });
    deadline.dispose();
    expect(deadline.signal.aborted).toBe(true);
  });
});

it('never expires after disposal', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const deadline = new PausableDeadline(runtime, BUDGET_MS);
    deadline.dispose();
    await taskSupport.sleep(runtime, HOLD_MS);
    expect(deadline.signal.aborted).toBe(false);
  });
});

