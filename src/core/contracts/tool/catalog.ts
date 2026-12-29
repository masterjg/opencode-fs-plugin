import type { AnyTool } from '../any-tool.js';

/** Read-only collection of tools available for plugin registration. */
export interface ToolCatalog {
  all: () => readonly AnyTool[];
}
