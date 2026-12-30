import { expect, it } from 'vitest';
import type { AnyTool } from '@/core/contracts/any-tool.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { executionSupport } from '@support/execution/execution-support.js';
import { ToolRegistrar as HostToolRegistrar } from '@/plugin/host/tool-registrar.js';
import { pluginSupport } from '@support/plugin/plugin-support.js';
import { SchemaDecorator as RecordingSchemaDecorator } from '@support/plugin/recording/schema-decorator.js';
import { ToolEditor as RecordingToolEditor } from '@support/plugin/recording/tool-editor.js';
import { ToolInvoker as RecordingToolInvoker } from '@support/plugin/recording/tool-invoker.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';
import { schema } from '@support/schema.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { EditorWriter as ToolEditorWriter } from '@/plugin/tool/editor-writer.js';
import type { TSchema } from '@sinclair/typebox';

interface HostFixture {
  readonly decorated: TSchema;
  readonly decorator: RecordingSchemaDecorator;
  readonly editor: RecordingToolEditor;
  readonly invoker: RecordingToolInvoker;
  readonly registrar: HostToolRegistrar;
  readonly result: RenderedResult;
  readonly tool: AnyTool;
}

/**
 * Creates the fixture.
 *
 * @returns The resulting value.
 */
const makeFixture = (): HostFixture => {
  const tool: AnyTool = pluginSupport.demoTool('demo', schema);
  const decorated: TSchema = { ...schema, description: 'decorated' };
  const result: RenderedResult = { content: 'rendered', metadata: { ok: true } };
  const editor = new RecordingToolEditor();
  const decorator = new RecordingSchemaDecorator(decorated);
  const invoker = new RecordingToolInvoker();
  invoker.result = result;
  return {
    decorated,
    decorator,
    editor,
    invoker,
    registrar: new HostToolRegistrar({
      decorator,
      editor,
      invoker,
    }),
    result,
    tool,
  };
};

/**
 * Handles the registered tool operation.
 *
 * @param editor The editor input.
 * @returns The resulting value.
 */
const registeredTool = (
  editor: Ro<RecordingToolEditor>,
): Parameters<ToolEditorWriter['add']>[number] => {
  expect(editor.tools).toHaveLength(CollectionSizes.single);
  const added = editor.tools[SequenceIndexes.first];
  if (typeof added === 'undefined') {
    throw new Error('missing registered tool');
  }
  return added;
};

it('registers decorated tool definitions with fs permission metadata', (): void => {
  const fixture = makeFixture();
  fixture.registrar.register(fixture.tool);
  expect(fixture.decorator.seen).toHaveLength(CollectionSizes.single);
  expect(fixture.decorator.seen[SequenceIndexes.first]).toBe(fixture.tool.schema);
  const added = registeredTool(fixture.editor);
  expect(added.input).toMatchObject(fixture.decorated);
  expect(added.input).not.toBe(fixture.decorated);
  expect(added.description).toBe('demo tool.');
  expect(added.name).toBe('demo');
  expect(added.options).toEqual({
    namespace: 'fs',
    permission: 'fs_demo',
  });
});

it('delegates host execution to the tool invoker', async (): Promise<void> => {
  const fixture = makeFixture();
  fixture.registrar.register(fixture.tool);
  const added = registeredTool(fixture.editor);
  const input: unknown = { name: 'alpha' };
  const context = executionSupport.toolContext();
  const rendered = await added.execute(input, context);
  expect(rendered).toBe(fixture.result);
  expect(fixture.invoker.invocations).toHaveLength(CollectionSizes.single);
  const record = fixture.invoker.invocations[SequenceIndexes.first];
  if (typeof record === 'undefined') {
    throw new Error('missing invocation');
  }
  expect(record.tool).toBe(fixture.tool);
  expect(record.input).toBe(input);
  expect(record.context).toBe(context);
});
