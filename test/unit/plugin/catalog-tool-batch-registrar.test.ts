import { expect, it } from 'vitest';
import type { AnyTool } from '@/core/contracts/any-tool.js';
import { FlagDetector as BackgroundFlagDetector } from '@/core/execution/background/flag-detector.js';
import {
  FlagSchemaDecorator as BackgroundFlagSchemaDecorator,
} from '@/core/execution/background/flag-schema-decorator.js';
import { BinaryAwareResultRenderer } from '@/core/execution/binary-aware-result-renderer.js';
import { CatalogToolBatchRegistrar } from '@/plugin/catalog-tool-batch-registrar.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Disposable } from '@/core/contracts/disposable.js';
import { DisposableJobManager } from '@support/plugin/disposable-job-manager.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { executionSupport } from '@support/execution/execution-support.js';
import { ListedToolCatalog } from '@support/plugin/listed-tool-catalog.js';
import { NormalizingErrorMapper } from '@/core/execution/normalizing-error-mapper.js';
import { pluginSupport } from '@support/plugin/plugin-support.js';
import { RecordingGateFactory } from '@support/execution/recording-gate-factory.js';
import { ToolEditor as RecordingToolEditor } from '@support/plugin/recording/tool-editor.js';
import type { Ro } from '@/core/readonly/ro.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { schema } from '@support/schema.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { SetupContext } from '@/plugin/setup-context.js';
import type { EditorWriter as ToolEditorWriter } from '@/plugin/tool/editor-writer.js';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';

/**
 * Creates the registrar.
 *
 * @returns The resulting value.
 */
const makeRegistrar = (): CatalogToolBatchRegistrar => {
  const tool: AnyTool = pluginSupport.demoTool('alpha', schema);
  return new CatalogToolBatchRegistrar({
    catalog: new ListedToolCatalog([tool]),
    decorator: new BackgroundFlagSchemaDecorator(new TypeBoxSchemaBuilder()),
    detector: new BackgroundFlagDetector(),
    errorMapper: new NormalizingErrorMapper(new ErrnoErrorNormalizer()),
    parser: new TypeBoxSchemaParser(),
    renderer: new BinaryAwareResultRenderer(),
  });
};

/**
 * Creates the context.
 *
 * @param editor The editor input.
 * @param handle The handle input.
 * @returns The resulting value.
 */
const makeContext = (
  editor: Ro<ToolEditorWriter>,
  handle: Disposable,
): SetupContext => pluginSupport.setupContext({
  tool: {
    /**
     * Handles the transform operation.
     *
     * @param callback The callback input.
     * @returns The resulting value.
     */
    transform: async (
      callback: (current: Ro<ToolEditorWriter>) => void,
    ): Promise<Disposable> => {
      await Promise.resolve();
      callback(editor);
      return handle;
    },
  },
});

/**
 * Asserts the tool.
 *
 * @param editor The editor input.
 */
const assertTool = (editor: Ro<RecordingToolEditor>): void => {
  expect(editor.namespaces).toEqual([{
    description: 'Linux-style filesystem and text tools with native command semantics.',
    name: 'fs',
  }]);
  const added = editor.tools.at(SequenceIndexes.first);
  if (typeof added === 'undefined') {
    throw new Error('missing registered tool');
  }
  expect(editor.tools).toHaveLength(CollectionSizes.single);
  expect(added.name).toBe('alpha');
  expect(added.options).toEqual({
    namespace: 'fs',
    permission: 'fs_alpha',
  });
};

/**
 * Asserts the invocation.
 *
 * @param editor The editor input.
 * @param gates The gates input.
 */
const assertInvocation = async (
  editor: Ro<RecordingToolEditor>,
  gates: Ro<RecordingGateFactory>,
): Promise<void> => {
  const added = editor.tools.at(SequenceIndexes.first);
  if (typeof added === 'undefined') {
    throw new Error('missing registered tool');
  }
  const context = executionSupport.toolContext();
  const rendered = await added.execute({ name: 'value' }, context);
  expect(rendered.metadata).toMatchObject({ ok: true });
  expect(gates.actions).toEqual(['fs_alpha']);
  expect(gates.identities).toEqual([{
    agent: 'agent',
    id: 'call',
    messageID: 'message',
    sessionID: 'session',
  }]);
};

it('registers the namespace and catalog tools through the host transform', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const editor = new RecordingToolEditor();
    const handle: Disposable = {
      /**
       * Handles the dispose operation.
       */
      dispose: async (): Promise<void> => await Promise.resolve(),
    };
    const gates = new RecordingGateFactory();
    const registration = pluginSupport.registration({
      gates,
      jobs: new DisposableJobManager(),
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
    });
    const returned = await makeRegistrar().register(
      makeContext(editor, handle),
      registration,
    );
    expect(returned).toBe(handle);
    assertTool(editor);
    await assertInvocation(editor, gates);
  });
});
