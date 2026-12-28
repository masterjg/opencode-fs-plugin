import type { AnyTool } from '../core/contracts/any-tool.js';
import type { AnyToolCopying } from '../core/schema/any-tool-copying.js';
import type { Ro } from '../core/support/readonly/ro.js';
import { SchemaRefreshingToolCopier } from '../core/schema/schema-refreshing-tool-copier.js';
import type { ToolCatalog } from '../core/contracts/tool-catalog.js';

/** Immutable catalog of tools registered by the plugin. */
export class ListedToolCatalog implements ToolCatalog {
  private readonly copies: Ro<AnyToolCopying> = new SchemaRefreshingToolCopier();

  private readonly tools: AnyTool[] = [];

  public constructor(tools: readonly Ro<AnyTool>[] = []) {
    for (const tool of tools) {
      this.tools.push(this.copies.copy(tool));
    }
  }

  public all(): readonly AnyTool[] {
    return [...this.tools];
  }
}
