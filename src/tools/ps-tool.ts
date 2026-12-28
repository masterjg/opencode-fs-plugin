import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { PsHandler } from '@/tools/ps/ps-handler.js';
import type { PsInput } from '@/tools/ps/ps-input.js';
import { PsSchema } from '@/tools/ps/ps-schema.js';

/** Tool specification for the `ps` tool. */
export class PsTool extends CatalogTool<PsInput> {
  public constructor() {
    super(new PsSchema(), new PsHandler());
  }
}
