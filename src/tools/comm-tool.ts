import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { CommHandler } from '@/tools/comm/comm-handler.js';
import type { CommInput } from '@/tools/comm/comm-input.js';
import { CommSchema } from '@/tools/comm/comm-schema.js';

/** Tool specification for the `comm` tool. */
export class CommTool extends CatalogTool<CommInput> {
  public constructor() {
    super(new CommSchema(), new CommHandler());
  }
}
