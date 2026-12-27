import { expect, it } from 'vitest';
import type { AnyTool } from '@/core/contracts/any-tool.js';
import { BackgroundFlagDetector } from '@/core/execution/background/is-background-request.js';
import { BackgroundFlagSchemaDecorator } from '@/core/execution/background/with-background-schema.js';
import type { BackgroundResult } from '@/core/execution/background-result.js';
import type { BackgroundRunner } from '@/core/execution/background-runner.js';
import { BinaryAwareResultRenderer } from '@/core/execution/format/binary-aware-result-renderer.js';
import { CatalogToolBatchRegistrar } from '@/plugin/register-tools.js';
import { DisposableJobManager } from '@support/plugin/disposable-job-manager.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { executionSupport } from '@support/execution/execution-support.js';
import { ListedToolCatalog } from '@/plugin/tool-registry.js';
import { NormalizingErrorMapper } from '@/core/execution/normalizing-error-mapper.js';
import { ONE } from '@/core/support/numbers/one.js';
import { pluginSupport } from '@support/plugin/plugin-support.js';
import { RecordingGateFactory } from '@support/execution/recording-gate-factory.js';
import { RecordingToolEditor } from '@support/plugin/recording-tool-editor.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { sandboxSupport } from '@support/sandbox/sandbox-support.js';
import { schema } from '@support/schema/schema-fixtures.js';
import type { SetupContext } from '@/plugin/setup-context.js';
import type { ToolEditorWriter } from '@/plugin/tool-editor-writer.js';
import type { ToolTransformHandle } from '@/plugin/tool-transform-handle.js';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const unusedBackground: BackgroundRunner = {
  start: async (): Promise<BackgroundResult> => {
    await Promise.resolve();
    throw new Error('background is unused');
  },
};

const makeRegistrar = (): CatalogToolBatchRegistrar => {
  const tool: AnyTool = pluginSupport.demoTool('alpha', schema);
  return new CatalogToolBatchRegistrar({
    background: unusedBackground,
    catalog: new ListedToolCatalog([tool]),
    decorator: new BackgroundFlagSchemaDecorator(new TypeBoxSchemaBuilder()),
    detector: new BackgroundFlagDetector(),
    errorMapper: new NormalizingErrorMapper(new ErrnoErrorNormalizer()),
    parser: new TypeBoxSchemaParser(),
    renderer: new BinaryAwareResultRenderer(),
  });
};

const makeContext = (
  editor: Ro<ToolEditorWriter>,
  handle: ToolTransformHandle,
): SetupContext => pluginSupport.setupContext({
  tool: {
    transform: async (
      callback: (current: Ro<ToolEditorWriter>) => void,
    ): Promise<ToolTransformHandle> => {
      await Promise.resolve();
      callback(editor);
      return handle;
    },
  },
});

const assertTool = (editor: Ro<RecordingToolEditor>): void => {
  expect(editor.namespaces).toEqual([{
    description: 'Linux-style filesystem and text tools with native command semantics.',
    name: 'fs',
  }]);
  const added = editor.tools[ZERO];
  if (typeof added === 'undefined') {
    throw new Error('missing registered tool');
  }
  expect(editor.tools).toHaveLength(ONE);
  expect(added.name).toBe('alpha');
  expect(added.options).toEqual({
    namespace: 'fs',
    permission: 'fs_alpha',
  });
};

const assertInvocation = async (
  editor: Ro<RecordingToolEditor>,
  gates: Ro<RecordingGateFactory>,
): Promise<void> => {
  const added = editor.tools[ZERO];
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
    const handle: ToolTransformHandle = {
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
