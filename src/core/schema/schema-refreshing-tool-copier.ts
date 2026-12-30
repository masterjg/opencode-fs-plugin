import type { AnyTool } from '@/core/contracts/any-tool.js';
import type { IO } from '@/core/contracts/io.js';
import { MutableSchemaParameterCopier } from '@/core/schema/mutable-schema-parameter-copier.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Copies tool specifications while replacing schemas with mutable deep copies.
 */
export class SchemaRefreshingToolCopier {
  private readonly copier: MutableSchemaParameterCopier;

  /**
   * Creates the schema refreshing tool copier instance.
   *
   * @param copier The copier input.
   */
  public constructor(copier: MutableSchemaParameterCopier = new MutableSchemaParameterCopier()) {
    this.copier = copier;
  }

  /**
   * Copies the configured value.
   *
   * @param tool The tool input.
   * @returns The resulting value.
   */
  public copy(tool: Ro<AnyTool>): AnyTool {
    return {
      description: tool.description,
      mutates: tool.mutates,
      name: tool.name,
      pipeable: tool.pipeable,

      /**
       * Runs the configured value.
       *
       * @param ctx The ctx input.
       * @param input The input argument.
       * @param io The io input.
       * @returns The resulting value.
       */
      run: async (
        ctx: Ro<RunContext>,
        input: Ro<never>,
        io: Ro<IO>,
      ): Promise<ToolResult> => await tool.run(
        ctx,
        input,
        io,
      ),
      schema: this.copier.copy(tool.schema),
    };
  }
}
