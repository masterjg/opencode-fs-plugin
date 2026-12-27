import type { AnyTool } from '../core/contracts/any-tool.js';
import { MutableSchemaParameterCopier } from '../core/schema/mutable-schema-parameter-copier.js';
import type { Ro } from '../core/support/readonly/ro.js';
import type { SchemaParameterCopier } from '../core/schema/schema-parameter-copier.js';
import type { ToolCatalog } from '../core/contracts/tool-catalog.js';

/** Immutable catalog of tools registered by the plugin. */
export class ListedToolCatalog implements ToolCatalog {
  private readonly copier: Ro<SchemaParameterCopier> = new MutableSchemaParameterCopier();

  private readonly tools: AnyTool[] = [];

  public constructor(tools: readonly Ro<AnyTool>[] = []) {
    for (const tool of tools) {
      this.tools.push(this.mutableTool(tool));
    }
  }

  public all(): readonly AnyTool[] {
    return [...this.tools];
  }

  private mutableTool(tool: Ro<AnyTool>): AnyTool {
    return {
      description: tool.description,
      mutates: tool.mutates,
      name: tool.name,
      pipeable: tool.pipeable,
      run: tool.run,
      schema: this.copier.copy(tool.schema),
    };
  }
}
