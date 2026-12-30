import type { AnyTool } from '@/core/contracts/any-tool.js';
import type { SchemaDecorator as BackgroundSchemaDecorator } from '@/core/execution/background/schema-decorator.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { EditorWriter as ToolEditorWriter } from '@/plugin/tool/editor-writer.js';
import type { ExecutionContext as ToolExecutionContext } from '@/core/contracts/tool/execution-context.js';
import type { Invoker as ToolInvoker } from '@/core/contracts/tool/invoker.js';
import type { TSchema } from '@sinclair/typebox';

/**
 * Registers one tool specification with the OpenCode host editor.
 */
export class ToolRegistrar {
  private readonly dependencies: Ro<HostToolRegistrarDependencies>;

  /**
   * Creates the tool registrar instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<HostToolRegistrarDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Registers the configured value.
   *
   * @param tool The tool input.
   */
  public register(tool: Ro<AnyTool>): void {
    const schema: TSchema = this.dependencies.decorator.decorate(tool.schema);
    const editor: ToolEditorWriter = this.dependencies.editor;
    editor.add({
      description: tool.description,

      /**
       * Executes the configured value.
       *
       * @param input The input argument.
       * @param context The context input.
       * @returns The resulting value.
       */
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

/**
 * Collaborators required by the host-backed tool registrar.
 */
interface HostToolRegistrarDependencies {
  readonly decorator: Ro<BackgroundSchemaDecorator>;
  readonly editor: Ro<ToolEditorWriter>;
  readonly invoker: Ro<ToolInvoker>;
}
