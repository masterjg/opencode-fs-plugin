import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsPluginHarness } from '@support/plugin/fs-plugin-harness.js';
import type { Ro } from '@/core/readonly/ro.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

/**
 * Handles the with plugin operation.
 *
 * @param run The run input.
 * @param failure The failure input.
 */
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
    expect(harness.factoryCalls).toHaveLength(CollectionSizes.single);
    const factoryCall = harness.factoryCalls[SequenceIndexes.first];
    if (typeof factoryCall === 'undefined') {
      throw new Error('missing factory call');
    }
    expect(factoryCall.context).toBe(harness.context);
    expect(factoryCall.sandbox).toBe(harness.sandbox);
    expect(harness.registerCalls).toHaveLength(CollectionSizes.single);
    const registerCall = harness.registerCalls[SequenceIndexes.first];
    if (typeof registerCall === 'undefined') {
      throw new Error('missing register call');
    }
    expect(registerCall.context).toBe(harness.context);
    expect(registerCall.registration).toBe(harness.registration);
    expect(harness.jobs.disposeCalls).toBe(CollectionSizes.empty);
    await cleanup.dispose();
    expect(harness.jobs.disposeCalls).toBe(CollectionSizes.single);
    expect(harness.handleDisposeCalls).toEqual([CollectionSizes.single]);
  });
});

it('disposes the tool handle even when job disposal fails', async (): Promise<void> => {
  await withPlugin(async (harness): Promise<void> => {
    const cleanup = await harness.setup();
    await expect(cleanup.dispose()).rejects.toThrow('dispose failed');
    expect(harness.jobs.disposeCalls).toBe(CollectionSizes.single);
    expect(harness.handleDisposeCalls).toEqual([CollectionSizes.single]);
  }, new Error('dispose failed'));
});
