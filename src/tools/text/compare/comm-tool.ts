import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { CommHandler } from '@/tools/text/compare/comm/handler.js';
import type { CommInput } from '@/tools/text/compare/comm/input.js';
import { CommSchema } from '@/tools/text/compare/comm/schema.js';

/** Tool specification for the `comm` tool. */
export class CommTool extends CatalogTool<CommInput> {
  public constructor() {
    super(new CommSchema(), new CommHandler());
  }
}
