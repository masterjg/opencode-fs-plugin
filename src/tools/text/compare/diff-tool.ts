import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as DiffHandler } from '@/tools/text/compare/diff/handler.js';
import type { Input as DiffInput } from '@/tools/text/compare/diff/input.js';
import { Schema as DiffSchema } from '@/tools/text/compare/diff/schema.js';

/**
 * Tool specification for the `diff` tool.
 */
export class DiffTool extends CatalogTool<DiffInput> {
  public constructor() {
    super(new DiffSchema(), new DiffHandler());
  }
}
