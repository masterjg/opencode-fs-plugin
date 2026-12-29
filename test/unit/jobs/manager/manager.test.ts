import * as path from 'node:path';
import { expect, it } from 'vitest';
import { support as jobSupport } from '@support/jobs/support.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import { SIXTY } from '@/core/support/numbers/values/sixty.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { THOUSAND } from '@/core/support/numbers/values/thousand.js';
import { TWO } from '@/core/support/numbers/digits/two.js';

it('starts jobs, persists status, and completes with results', async (): Promise<void> => {
  await jobSupport.withManager({ ttlMs: SIXTY * THOUSAND }, async (fixture): Promise<void> => {
    const gate = jobSupport.hold();
    const job = await fixture.manager.start('cp', async () => await gate.promise);
    expect(job.state).toBe('running');
    expect(fixture.manager.status(job.id).state).toBe('running');
    expect(fixture.manager.list()).toHaveLength(ONE);
    const statusPath: string = path.join(fixture.dir, `${job.id}.json`);
    const raw: string = await fixture.runtime.fs.readFile(statusPath, 'utf8');
    expect(raw).toContain('"state":"running"');
    gate.release(jobSupport.ok);
    const waited = await fixture.manager.wait(job.id, THOUSAND);
    expect(waited.result).toEqual(jobSupport.ok);
    expect(waited.status.state).toBe('completed');
    expect(waited.timedOut).toBe(false);
    const finalRaw: string = await fixture.runtime.fs.readFile(statusPath, 'utf8');
    expect(finalRaw).toContain('"hasResult":true');
    expect(finalRaw).not.toContain('statusPath');
  });
});

it('records failures without persisting error detail', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    const job = await fixture.manager.start('grep', jobSupport.failing('boom'));
    const waited = await fixture.manager.wait(job.id, THOUSAND);
    expect(waited).toMatchObject({
      status: {
        error: 'boom',
        state: 'failed',
      },
      timedOut: false,
    });
    expect(waited.result).toBeUndefined();
    const raw: string = await fixture.runtime.fs.readFile(
      path.join(fixture.dir, `${job.id}.json`),
      'utf8',
    );
    expect(raw).not.toContain('boom');
    expect(raw).toContain('"state":"failed"');
    const again = await fixture.manager.wait(job.id, THOUSAND);
    expect(again.status.state).toBe('failed');
  });
});

it('cancels running jobs through their abort signal', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    const job = await fixture.manager.start(
      'rm',
      async (signal): Promise<RenderedResult> => await jobSupport.abortOnSignal(signal, 'aborted'),
    );
    expect(fixture.manager.cancel(job.id).state).toBe('cancelled');
    const waited = await fixture.manager.wait(job.id, THOUSAND);
    expect(waited.status).toMatchObject({
      error: 'aborted',
      state: 'cancelled',
    });
    expect(fixture.manager.cancel(job.id).state).toBe('cancelled');
  });
});

it('aborts jobs exceeding their running TTL', async (): Promise<void> => {
  await jobSupport.withManager({ ttlMs: TEN + TEN }, async (fixture): Promise<void> => {
    const job = await fixture.manager.start(
      'cp',
      async (signal): Promise<RenderedResult> => await jobSupport.abortOnSignal(signal, 'ttl'),
    );
    const waited = await fixture.manager.wait(job.id, THOUSAND);
    expect(waited.status).toMatchObject({
      error: 'ttl',
      state: 'cancelled',
    });
  });
});

it('times out waits and completes after a later wait', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    const gate = jobSupport.hold();
    const job = await fixture.manager.start('tar', async () => await gate.promise);
    const before = await fixture.manager.wait(job.id, TEN);
    expect(before.timedOut).toBe(true);
    expect(before.status.state).toBe('running');
    expect(before.result).toBeUndefined();
    gate.release(jobSupport.ok);
    const after = await fixture.manager.wait(job.id, THOUSAND);
    expect(after.timedOut).toBe(false);
    expect(after.status.state).toBe('completed');
    expect(after.result).toEqual(jobSupport.ok);
  });
});

it('filters by owner and rejects unknown jobs', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    await expect(fixture.manager.start(
      'cp',
      jobSupport.immediate(),
      '',
    ))
      .rejects.toMatchObject({ code: 'invalid' });
    const other = await fixture.manager.start(
      'cp',
      jobSupport.immediate(),
      'alice',
    );
    await fixture.manager.wait(
      other.id,
      THOUSAND,
      'alice',
    );
    expect(fixture.manager.list()).toEqual([]);
    expect(fixture.manager.list('alice')).toHaveLength(ONE);
    expect((): unknown => fixture.manager.status(other.id)).toThrow();
    expect((): unknown => fixture.manager.cancel(other.id)).toThrow();
    await expect(fixture.manager.wait(other.id, THOUSAND))
      .rejects.toMatchObject({ code: 'not-found' });
    expect((): unknown => fixture.manager.status('missing')).toThrow();
  });
});

it('enforces the running limit and recovers after completion', async (): Promise<void> => {
  await jobSupport.withManager({ limit: ONE }, async (fixture): Promise<void> => {
    const gate = jobSupport.hold();
    const first = await fixture.manager.start('cp', async () => await gate.promise);
    await expect(fixture.manager.start('cp', jobSupport.immediate()))
      .rejects.toMatchObject({ code: 'busy' });
    gate.release(jobSupport.ok);
    await fixture.manager.wait(first.id, THOUSAND);
    const next = await jobSupport.settle(fixture.manager, 'cp');
    expect(next.status.state).toBe('completed');
  });
});

it('evicts oldest finished jobs at retention capacity', async (): Promise<void> => {
  await jobSupport.withManager({
    retainedLimit: TWO,
    ttlMs: SIXTY * THOUSAND,
  }, async (fixture): Promise<void> => {
    const first = await jobSupport.settle(fixture.manager, 'cp');
    const second = await jobSupport.settle(fixture.manager, 'stat');
    const third = await fixture.manager.start('rm', jobSupport.immediate());
    await fixture.manager.wait(third.id, THOUSAND);
    expect((): unknown => fixture.manager.status(first.status.id)).toThrow();
    expect(fixture.manager.status(second.status.id).state).toBe('completed');
    const firstPath: string = path.join(fixture.dir, `${first.status.id}.json`);
    await expect(fixture.runtime.fs.access(firstPath)).rejects.toThrow();
  });
});

it('rejects admission when retention is full of running jobs', async (): Promise<void> => {
  await jobSupport.withManager({ retainedLimit: ONE }, async (fixture): Promise<void> => {
    const gate = jobSupport.hold();
    const running = await fixture.manager.start('cp', async () => await gate.promise);
    await expect(fixture.manager.start('stat', jobSupport.immediate()))
      .rejects.toMatchObject({ code: 'busy' });
    gate.release(jobSupport.ok);
    await fixture.manager.wait(running.id, THOUSAND);
  });
});
