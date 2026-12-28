import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { LsHandler } from '@/tools/ls/ls-handler.js';
import type { LsInput } from '@/tools/ls/ls-input.js';
import { LsSchema } from '@/tools/ls/ls-schema.js';

/** Tool specification for the `ls` tool. */
export class LsTool extends CatalogTool<LsInput> {
  public constructor() {
    super(new LsSchema(), new LsHandler());
  }
}
