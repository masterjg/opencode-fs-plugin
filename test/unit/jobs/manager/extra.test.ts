import * as path from 'node:path';
import { expect, it } from 'vitest';
import { support as jobSupport } from '@support/jobs/support.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import { SIXTY } from '@/core/support/numbers/values/sixty.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { THOUSAND } from '@/core/support/numbers/values/thousand.js';
import { TWO } from '@/core/support/numbers/digits/two.js';

it('removes completed jobs and status files after the cleanup TTL', async (): Promise<void> => {
  await jobSupport.withManager({ ttlMs: TEN + TEN }, async (fixture): Promise<void> => {
    const settled = await jobSupport.settle(fixture.manager, 'stat');
    const statusPath: string = path.join(fixture.dir, `${settled.status.id}.json`);
    await expect(fixture.runtime.fs.access(statusPath)).resolves.toBeUndefined();
    await jobSupport.sleep(fixture.runtime, SIXTY);
    expect(fixture.manager.list()).toEqual([]);
    await expect(fixture.runtime.fs.access(statusPath)).rejects.toThrow();
  });
});

it('disposes running jobs, aborts them, and clears the registry', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    await fixture.manager.start(
      'cp',
      async (signal): Promise<RenderedResult> => await jobSupport.abortOnSignal(signal, 'aborted'),
    );
    const disposal = fixture.manager.dispose();
    expect(fixture.manager.list()).toEqual([]);
    await disposal;
    await jobSupport.sleep(fixture.runtime, TEN);
    expect(fixture.manager.list()).toEqual([]);
  });
});

it('cancels jobs that resolve after abort without storing results', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    const job = await fixture.manager.start(
      'cp',
      jobSupport.resolveOnAbort(jobSupport.ok),
    );
    fixture.manager.cancel(job.id);
    const waited = await fixture.manager.wait(job.id, THOUSAND);
    expect(waited.status.state).toBe('cancelled');
    expect(waited.result).toBeUndefined();
  });
});

it('lists multiple local jobs with stable snapshots', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    const first = await fixture.manager.start('cp', jobSupport.immediate());
    const second = await fixture.manager.start('stat', jobSupport.immediate());
    expect(fixture.manager.list()).toHaveLength(TWO);
    expect(fixture.manager.status(first.id).tool).toBe('cp');
    expect(fixture.manager.status(second.id).tool).toBe('stat');
    await fixture.manager.wait(first.id, THOUSAND);
    await fixture.manager.wait(second.id, THOUSAND);
    expect(fixture.manager.list().map((job): string => job.tool)
      .sort()).toEqual(['cp', 'stat']);
  });
});
