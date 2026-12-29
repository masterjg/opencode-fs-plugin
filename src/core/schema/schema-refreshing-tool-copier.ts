import type { AnyTool } from '@/core/contracts/any-tool.js';
import type { IO } from '@/core/contracts/io.js';
import { MutableSchemaParameterCopier } from '@/core/schema/mutable-schema-parameter-copier.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/** Copies tool specifications while replacing schemas with mutable deep copies. */
export class SchemaRefreshingToolCopier {
  private readonly copier: MutableSchemaParameterCopier;

  public constructor(copier: MutableSchemaParameterCopier = new MutableSchemaParameterCopier()) {
    this.copier = copier;
  }

  public copy(tool: Ro<AnyTool>): AnyTool {
    return {
      description: tool.description,
      mutates: tool.mutates,
      name: tool.name,
      pipeable: tool.pipeable,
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
