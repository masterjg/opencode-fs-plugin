import { expect, it } from 'vitest';
import { FsError } from '@/core/errors/fs-error.js';
import { sandboxOverrideSupport } from '@support/fs/sandbox-override-support.js';
import { TailTool } from '@/tools/text/read/tail-tool.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';

it('propagates configured follow target resolution failures', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const nonFs = sandboxOverrideSupport.override(fixture.sandbox, {
      /**
       * Resolves the follow.
       */
      resolveFollow: async (): Promise<never> => {
        await Promise.resolve();
        throw new Error('boom');
      },
    });
    const nonFsActive = textToolSupport.contextWith(fixture, { sandbox: nonFs });
    await expect(textToolSupport.invoke(new TailTool(), nonFsActive, {
      follow: true,
      paths: ['x.txt'],
    })).rejects.toThrow('boom');
    const coded = sandboxOverrideSupport.override(fixture.sandbox, {
      /**
       * Resolves the follow.
       *
       * @returns The propagated rejection.
       */
      resolveFollow: async (): Promise<never> => await Promise.reject(
        new FsError('follow denied', 'access'),
      ),
    });
    const codedActive = textToolSupport.contextWith(fixture, { sandbox: coded });
    await expect(textToolSupport.invoke(new TailTool(), codedActive, {
      follow: true,
      paths: ['x.txt'],
    })).rejects.toMatchObject({ code: 'access' });
  });
});
