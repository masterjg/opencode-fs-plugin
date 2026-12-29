import { expect, it } from 'vitest';
import { FsPluginHarness } from '@support/plugin/fs-plugin-harness.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const withPlugin = async (
  run: (harness: Ro<FsPluginHarness>) => Promise<void>,
  failure?: Ro<Error>,
): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const harness = new FsPluginHarness(
      fixture.runtime,
      fixture.root,
      fixture.sandbox,
      failure,
    );
    await run(harness);
  });
};

it('wires sandbox, registration, and tools for the plugin setup', async (): Promise<void> => {
  await withPlugin(async (harness): Promise<void> => {
    const cleanup = await harness.setup();
    expect(harness.plugin.id).toBe('opencode-fs-plugin');
    expect(harness.rootCalls).toEqual([harness.context]);
    expect(harness.sandboxCreateCalls).toEqual([harness.sandbox.root]);
    expect(harness.factoryCalls).toHaveLength(ONE);
    const factoryCall = harness.factoryCalls[ZERO];
    if (typeof factoryCall === 'undefined') {
      throw new Error('missing factory call');
    }
    expect(factoryCall.context).toBe(harness.context);
    expect(factoryCall.sandbox).toBe(harness.sandbox);
    expect(harness.registerCalls).toHaveLength(ONE);
    const registerCall = harness.registerCalls[ZERO];
    if (typeof registerCall === 'undefined') {
      throw new Error('missing register call');
    }
    expect(registerCall.context).toBe(harness.context);
    expect(registerCall.registration).toBe(harness.registration);
    expect(harness.jobs.disposeCalls).toBe(ZERO);
    await cleanup.dispose();
    expect(harness.jobs.disposeCalls).toBe(ONE);
    expect(harness.handleDisposeCalls).toEqual([ONE]);
  });
});

it('disposes the tool handle even when job disposal fails', async (): Promise<void> => {
  await withPlugin(async (harness): Promise<void> => {
    const cleanup = await harness.setup();
    await expect(cleanup.dispose()).rejects.toThrow('dispose failed');
    expect(harness.jobs.disposeCalls).toBe(ONE);
    expect(harness.handleDisposeCalls).toEqual([ONE]);
  }, new Error('dispose failed'));
});
