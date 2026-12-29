import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { Disposable } from '@/core/contracts/disposable.js';
import { OpencodePlugin } from '@/plugin/opencode-plugin.js';
import type { Assert as PermissionAssert } from '@/core/permissions/assert.js';
import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';
import type { PluginEntrypoint } from '@/plugin/plugin-entrypoint.js';
import { ToolEditor as RecordingToolEditor } from '@support/plugin/recording/tool-editor.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import type { SetupContext } from '@/plugin/setup-context.js';
import type { EditorHost as ToolEditorHost } from '@/plugin/tool/editor-host.js';
import type { EditorWriter as ToolEditorWriter } from '@/plugin/tool/editor-writer.js';

const DISPOSAL_COUNT_STEP = 1;
const HANDLE_DISPOSAL_MARKER = 1;

const permissionInput = (): PermissionAssertInput => ({
  action: 'fs_read',
  agent: 'agent',
  resources: ['/repo/a'],
  save: ['/repo/b'],
  sessionID: 'session',
  source: {
    id: 'source',
    messageID: 'message',
    type: 'tool',
  },
});

const permissionSource = {
  get: async (): Promise<{ readonly permissions: readonly [] }> => {
    await Promise.resolve();
    return { permissions: [] };
  },
};

class RecordingPluginHost {
  public context: Ro<SetupContext> | undefined;

  public disposed: number = CollectionSizes.empty;

  public readonly handleDisposals: number[] = [];

  public readonly permissionCalls: Ro<PermissionAssertInput>[] = [];

  public readonly writers: RecordingToolEditor[] = [];

  public permission(): PermissionAssert {
    return {
      assert: async (request): Promise<void> => {
        await Promise.resolve();
        this.permissionCalls.push(request);
      },
    };
  }

  public plugin(): PluginEntrypoint {
    return {
      id: 'fake',
      setup: async (context): Promise<Disposable> => {
        await Promise.resolve();
        this.context = context;
        await context.permission.assert(permissionInput());
        const handle = await context.tool.transform((editor): void => {
          editor.namespace({ description: 'Tools', name: 'fs' });
        });
        await handle.dispose();
        return {
          dispose: async (): Promise<void> => {
            await Promise.resolve();
            this.disposed += DISPOSAL_COUNT_STEP;
          },
        };
      },
    };
  }

  public tool(): ToolEditorHost {
    return {
      transform: async (
        callback: (editor: Ro<ToolEditorWriter>) => void,
      ): Promise<Disposable> => {
        await Promise.resolve();
        const writer = new RecordingToolEditor();
        callback(writer);
        this.writers.push(writer);
        return {
          dispose: async (): Promise<void> => {
            await Promise.resolve();
            this.handleDisposals.push(HANDLE_DISPOSAL_MARKER);
          },
        };
      },
    };
  }
}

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
  expect(host.permissionCalls).toEqual([permissionInput()]);
  await cleanup();
  expect(host.disposed).toBe(CollectionSizes.single);
});

it('constructs the plugin with its default dependencies', (): void => {
  const plugin = new OpencodePlugin();
  expect(plugin.id).toBe('opencode-fs-plugin');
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
  expect(host.permissionCalls).toEqual([permissionInput()]);
  expect(host.writers[SequenceIndexes.first]?.namespaces).toEqual([{ description: 'Tools', name: 'fs' }]);
  expect(host.handleDisposals).toEqual([HANDLE_DISPOSAL_MARKER]);
  expect(host.disposed).toBe(CollectionSizes.empty);
  await cleanup();
  expect(host.disposed).toBe(CollectionSizes.single);
});
