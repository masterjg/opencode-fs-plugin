import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Disposable } from '@/core/contracts/disposable.js';
import type { Assert as PermissionAssert } from '@/core/permissions/assert.js';
import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';
import type { PluginEntrypoint } from '@/plugin/plugin-entrypoint.js';
import { ToolEditor as RecordingToolEditor } from '@support/plugin/recording/tool-editor.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SetupContext } from '@/plugin/setup-context.js';
import type { EditorHost as ToolEditorHost } from '@/plugin/tool/editor-host.js';
import type { EditorWriter as ToolEditorWriter } from '@/plugin/tool/editor-writer.js';

const DISPOSAL_COUNT_STEP = 1;

const HANDLE_DISPOSAL_MARKER = 1;

/**
 * Represents the recording plugin host component.
 */
export class RecordingPluginHost {
  public static readonly handleDisposalMarker: number = HANDLE_DISPOSAL_MARKER;

  public context: Ro<SetupContext> | undefined;

  public disposed: number = CollectionSizes.empty;

  public readonly handleDisposals: number[] = [];

  public readonly permissionCalls: Ro<PermissionAssertInput>[] = [];

  public readonly writers: RecordingToolEditor[] = [];

  /**
   * Builds a permission assertion input fixture.
   *
   * @returns The resulting value.
   */
  public static permissionInput(): PermissionAssertInput {
    return {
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
    };
  }

  /**
   * Handles the permission operation.
   *
   * @returns The resulting value.
   */
  public permission(): PermissionAssert {
    return {
      /**
       * Asserts the configured value.
       *
       * @param request The request input.
       */
      assert: async (request): Promise<void> => {
        await Promise.resolve();
        this.permissionCalls.push(request);
      },
    };
  }

  /**
   * Handles the plugin operation.
   *
   * @returns The resulting value.
   */
  public plugin(): PluginEntrypoint {
    return {
      id: 'fake',

      /**
       * Handles the setup operation.
       *
       * @param context The context input.
       * @returns The resulting value.
       */
      setup: async (context): Promise<Disposable> => {
        await Promise.resolve();
        this.context = context;
        await context.permission.assert(RecordingPluginHost.permissionInput());
        const handle = await context.tool.transform((editor): void => {
          editor.namespace({ description: 'Tools', name: 'fs' });
        });
        await handle.dispose();
        return {
          /**
           * Handles the dispose operation.
           */
          dispose: async (): Promise<void> => {
            await Promise.resolve();
            this.disposed += DISPOSAL_COUNT_STEP;
          },
        };
      },
    };
  }

  /**
   * Handles the tool operation.
   *
   * @returns The resulting value.
   */
  public tool(): ToolEditorHost {
    return {
      /**
       * Handles the transform operation.
       *
       * @param callback The callback input.
       * @returns The resulting value.
       */
      transform: async (
        callback: (editor: Ro<ToolEditorWriter>) => void,
      ): Promise<Disposable> => {
        await Promise.resolve();
        const writer = new RecordingToolEditor();
        callback(writer);
        this.writers.push(writer);
        return {
          /**
           * Handles the dispose operation.
           */
          dispose: async (): Promise<void> => {
            await Promise.resolve();
            this.handleDisposals.push(RecordingPluginHost.handleDisposalMarker);
          },
        };
      },
    };
  }
}
