import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import opencodeFsPlugin from '@/opencode-fs-plugin.js';
import { OpencodePlugin } from '@/plugin/opencode-plugin.js';
import { RecordingPluginHost } from '@support/plugin/recording/recording-plugin-host.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const permissionSource = {
  /**
   * Gets the configured value.
   *
   * @returns The resulting value.
   */
  get: async (): Promise<{ readonly permissions: readonly [] }> => {
    await Promise.resolve();
    return { permissions: [] };
  },
};

it('runs setup when detached from the plugin instance', async (): Promise<void> => {
  const host = new RecordingPluginHost();
  const plugin = new OpencodePlugin(host.plugin());
  const setup = plugin.setup.bind(null);
  const context = {
    location: {
      directory: '/repo',
      project: { canonical: '/repo' },
    },
    options: {},
    permission: host.permission(),
    tool: host.tool(),
  };
  const cleanup = await setup(context);
  expect(host.context?.location.directory).toBe('/repo');
  expect(host.permissionCalls).toEqual([RecordingPluginHost.permissionInput()]);
  await cleanup();
  expect(host.disposed).toBe(CollectionSizes.single);
});

it('constructs the plugin with its default dependencies', (): void => {
  const plugin = new OpencodePlugin();
  expect(plugin.id).toBe('opencode-fs-plugin');
});

it('exports the configured plugin as the default entrypoint', (): void => {
  expect(opencodeFsPlugin.id).toBe('opencode-fs-plugin');
});

it('maps setup permission and tool hooks through the plugin entrypoint', async (): Promise<void> => {
  const host = new RecordingPluginHost();
  const options = {};
  const context = {
    agent: permissionSource,
    location: {
      directory: '/repo',
      project: { canonical: '/repo' },
    },
    options,
    permission: host.permission(),
    session: permissionSource,
    tool: host.tool(),
  };
  const cleanup = await new OpencodePlugin(host.plugin()).setup(context);
  expect(host.context?.location.directory).toBe('/repo');
  expect(host.context?.options).toBe(options);
  expect(host.context?.agent).toBe(permissionSource);
  expect(host.context?.session).toBe(permissionSource);
  expect(host.permissionCalls).toEqual([RecordingPluginHost.permissionInput()]);
  expect(host.writers[SequenceIndexes.first]?.namespaces).toEqual([{ description: 'Tools', name: 'fs' }]);
  expect(host.handleDisposals).toEqual([RecordingPluginHost.handleDisposalMarker]);
  expect(host.disposed).toBe(CollectionSizes.empty);
  await cleanup();
  expect(host.disposed).toBe(CollectionSizes.single);
});
