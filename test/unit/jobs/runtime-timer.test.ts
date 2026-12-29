import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { support as jobSupport } from '@support/jobs/support.js';
import { JobTimer as RuntimeJobTimer } from '@/core/jobs/runtime/job-timer.js';

const TIMER_RUN_INCREMENT = 1;

const TIMER_DELAY_MS = 10;

const TIMER_WAIT_MS = 40;

it('schedules, replaces, and cancels runtime job timers', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    const timer = new RuntimeJobTimer(fixture.runtime);
    let firstRuns: number = CollectionSizes.empty;
    let secondRuns: number = CollectionSizes.empty;
    timer.schedule('job', TIMER_DELAY_MS, (): void => {
      firstRuns += TIMER_RUN_INCREMENT;
    });
    timer.schedule('job', TIMER_DELAY_MS, (): void => {
      secondRuns += TIMER_RUN_INCREMENT;
    });
    await jobSupport.sleep(fixture.runtime, TIMER_WAIT_MS);
    expect(firstRuns).toBe(CollectionSizes.empty);
    expect(secondRuns).toBe(CollectionSizes.single);
    timer.schedule('other', TIMER_DELAY_MS, (): void => {
      firstRuns += TIMER_RUN_INCREMENT;
    });
    timer.cancel('other');
    timer.cancel('missing');
    await jobSupport.sleep(fixture.runtime, TIMER_WAIT_MS);
    expect(firstRuns).toBe(CollectionSizes.empty);
  });
});
