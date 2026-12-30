import type { AnyTool } from '@/core/contracts/any-tool.js';

/**
 * Read-only collection of tools available for plugin registration.
 */
export interface Catalog {
  all: () => readonly AnyTool[];
}
