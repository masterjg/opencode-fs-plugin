import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as CommHandler } from '@/tools/text/compare/comm/handler.js';
import type { Input as CommInput } from '@/tools/text/compare/comm/input.js';
import { Schema as CommSchema } from '@/tools/text/compare/comm/schema.js';

/**
 * Tool specification for the `comm` tool.
 */
export class CommTool extends CatalogTool<CommInput> {
  public constructor() {
    super(new CommSchema(), new CommHandler());
  }
}
