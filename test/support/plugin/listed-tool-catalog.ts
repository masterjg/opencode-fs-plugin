import type { AnyTool } from '@/core/contracts/any-tool.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SchemaRefreshingToolCopier } from '@/core/schema/schema-refreshing-tool-copier.js';
import type { Catalog as ToolCatalog } from '@/core/contracts/tool/catalog.js';

/**
 * Immutable catalog of tools registered by the plugin.
 */
export class ListedToolCatalog implements ToolCatalog {
  private readonly copies: SchemaRefreshingToolCopier = new SchemaRefreshingToolCopier();

  private readonly tools: AnyTool[] = [];

  /**
   * Creates the listed tool catalog instance.
   *
   * @param tools The tools input.
   */
  public constructor(tools: readonly Ro<AnyTool>[] = []) {
    for (const tool of tools) {
      this.tools.push(this.copies.copy(tool));
    }
  }

  /**
   * Handles the all operation.
   *
   * @returns The resulting value.
   */
  public all(): readonly AnyTool[] {
    return [...this.tools];
  }
}
