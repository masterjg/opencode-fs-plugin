import { expect, it } from 'vitest';
import { askFixtures } from '@support/runtime/ask-fixtures.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { PendingAskTracker } from '@/core/runtime/abort/pending-ask-tracker.js';

const SETTLED_VALUE = 'settled';

it('tracks overlapping asks and notifies only on transitions', async (): Promise<void> => {
  const tracker = new PendingAskTracker();
  const seen: boolean[] = [];
  const unsubscribe = tracker.subscribe((asking: boolean): void => {
    seen.push(asking);
  });
  const first = askFixtures.heldAsk(tracker);
  const second = askFixtures.heldAsk(tracker);
  expect(tracker.asking).toBe(true);
  first.ask.release();
  await first.pending;
  expect(tracker.asking).toBe(true);
  second.ask.release();
  await second.pending;
  expect(seen).toEqual([true, false]);
  expect(tracker.asking).toBe(false);
  unsubscribe();
  unsubscribe();
  expect(await tracker.run(async (): Promise<string> => {
    await Promise.resolve();
    return SETTLED_VALUE;
  })).toBe(SETTLED_VALUE);
  expect(seen).toHaveLength(CollectionSizes.single + CollectionSizes.single);
});

it('propagates ask failures after settling', async (): Promise<void> => {
  const tracker = new PendingAskTracker();
  await expect(tracker.run(async (): Promise<void> => {
    await Promise.resolve();
    throw new Error('unanswered');
  })).rejects.toThrow('unanswered');
  expect(tracker.asking).toBe(false);
});
