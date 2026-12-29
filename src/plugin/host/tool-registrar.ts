import type { AnyTool } from '../../core/contracts/any-tool.js';
import type { BackgroundSchemaDecorator } from '../../core/execution/background/schema-decorator.js';
import type { RenderedResult } from '../../core/contracts/rendered-result.js';
import type { Ro } from '../../core/support/readonly/ro.js';
import type { ToolEditorWriter } from '../tool/editor-writer.js';
import type { ToolExecutionContext } from '../../core/contracts/tool/execution-context.js';
import type { ToolInvoker } from '../../core/contracts/tool/invoker.js';
import type { TSchema } from '@sinclair/typebox';

/** Registers one tool specification with the OpenCode host editor. */
export class HostToolRegistrar {
  private readonly dependencies: Ro<HostToolRegistrarDependencies>;

  public constructor(dependencies: Ro<HostToolRegistrarDependencies>) {
    this.dependencies = dependencies;
  }

  public register(tool: Ro<AnyTool>): void {
    const schema: TSchema = this.dependencies.decorator.decorate(tool.schema);
    const editor: ToolEditorWriter = this.dependencies.editor;
    editor.add({
      description: tool.description,
      execute: async (
        input: unknown,
        context: Ro<ToolExecutionContext>,
      ): Promise<RenderedResult> => await this.dependencies.invoker.invoke(
        tool,
        input,
        context,
      ),
      input: schema,
      name: tool.name,
      options: {
        namespace: 'fs',
        permission: `fs_${tool.name}`,
      },
    });
  }
}

/** Collaborators required by the host-backed tool registrar. */
interface HostToolRegistrarDependencies {
  readonly decorator: Ro<BackgroundSchemaDecorator>;
  readonly editor: Ro<ToolEditorWriter>;
  readonly invoker: Ro<ToolInvoker>;
}
