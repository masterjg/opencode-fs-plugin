import * as path from 'node:path';
import { expect, it } from 'vitest';
import { support as jobSupport } from '@support/jobs/support.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { SIXTY } from '@/core/support/numbers/values/sixty.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { THOUSAND } from '@/core/support/numbers/values/thousand.js';

it('removes admitted jobs when the initial status write fails', async (): Promise<void> => {
  await jobSupport.withFaultyManager(
    () => ({ writeFile: jobSupport.failingFs('EACCES', 'denied') }),
    {},
    async (fixture): Promise<void> => {
      await expect(fixture.manager.start('cp', jobSupport.immediate()))
        .rejects.toMatchObject({ code: 'access' });
      expect(fixture.manager.list()).toEqual([]);
    },
  );
});

it('keeps results when the final status write fails', async (): Promise<void> => {
  await jobSupport.withFaultyManager(
    jobSupport.renameOnSecond(async (): Promise<void> => {
      await Promise.resolve();
      throw jobSupport.codedError('EACCES', 'rename');
    }),
    {},
    async (fixture): Promise<void> => {
      const job = await fixture.manager.start('cp', jobSupport.immediate());
      const waited = await fixture.manager.wait(job.id, THOUSAND);
      expect(waited.status.state).toBe('completed');
      expect(waited.result).toEqual(jobSupport.ok);
    },
  );
});

it('survives eviction cleanup failures', async (): Promise<void> => {
  await jobSupport.withFaultyManager(
    () => ({ rm: jobSupport.failingFs('EACCES', 'denied') }),
    {
      retainedLimit: ONE,
      ttlMs: SIXTY * THOUSAND,
    },
    async (fixture): Promise<void> => {
      await jobSupport.settle(fixture.manager, 'stat');
      const second = await fixture.manager.start('cp', jobSupport.immediate());
      await fixture.manager.wait(second.id, THOUSAND);
      expect(fixture.manager.list().map((job): string => job.id)).toEqual([second.id]);
    },
  );
});

it('survives cleanup-TTL status removal failures', async (): Promise<void> => {
  const options = { ttlMs: TEN + TEN };
  await jobSupport.withFaultyManager(
    () => ({ rm: jobSupport.failingFs('EACCES', 'denied') }),
    options,
    async (fixture): Promise<void> => {
      await jobSupport.settle(fixture.manager, 'stat');
      await jobSupport.sleep(fixture.runtime, SIXTY);
      expect(fixture.manager.list()).toEqual([]);
    },
  );
});

it('waits for an in-flight final status write during disposal', async (): Promise<void> => {
  const started = jobSupport.gate();
  const release = jobSupport.gate();
  await jobSupport.withFaultyManager(
    jobSupport.renameOnSecond(async (): Promise<void> => {
      started.resolve(true);
      await release.promise;
    }),
    {},
    async (fixture): Promise<void> => {
      await fixture.manager.start('stat', jobSupport.immediate());
      await started.promise;
      let disposed: boolean = false;
      const disposal: Promise<void> = fixture.manager.dispose().then((): void => {
        disposed = true;
      });
      await Promise.resolve();
      expect(disposed).toBe(false);
      release.resolve(true);
      await disposal;
    },
  );
});

it('rejects job directories that are files, symlinks, or root', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    const file: string = path.join(fixture.root, 'not-a-dir');
    await fixture.runtime.fs.writeFile(file, 'x');
    await jobSupport.withManagerAt(fixture, file, {}, async (instance): Promise<void> => {
      await expect(instance.start('cp', jobSupport.immediate())).rejects.toThrow();
      expect(instance.list()).toEqual([]);
    });
    const target: string = path.join(fixture.root, 'target');
    await fixture.runtime.fs.mkdir(target, { recursive: true });
    const link: string = path.join(fixture.root, 'jobs-link');
    await fixture.runtime.fs.symlink(target, link);
    await jobSupport.withManagerAt(
      fixture,
      path.join(link, 'jobs'),
      {},
      async (instance): Promise<void> => {
        await expect(instance.start('cp', jobSupport.immediate()))
          .rejects.toMatchObject({ code: 'invalid' });
        expect(instance.list()).toEqual([]);
      },
    );
    await jobSupport.withManagerAt(fixture, '/', {}, async (instance): Promise<void> => {
      await expect(instance.start('cp', jobSupport.immediate()))
        .rejects.toMatchObject({ code: 'invalid' });
    });
  });
});

it('ignores execution when a job is disposed before it starts', async (): Promise<void> => {
  const started: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();
  const release: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();
  await jobSupport.withFaultyManager(
    jobSupport.renameOn(ONE, async (): Promise<void> => {
      started.resolve(true);
      await release.promise;
    }),
    { ttlMs: TEN + TEN },
    async (fixture): Promise<void> => {
      const pending = fixture.manager.start('cp', jobSupport.immediate());
      await started.promise;
      await fixture.manager.dispose();
      release.resolve(true);
      await pending;
      expect(fixture.manager.list()).toEqual([]);
      await jobSupport.sleep(fixture.runtime, SIXTY);
    },
  );
});

it('disposes completed jobs idempotently', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    await jobSupport.settle(fixture.manager, 'stat');
    await fixture.manager.dispose();
    expect(fixture.manager.list()).toEqual([]);
    await fixture.manager.dispose();
  });
});
