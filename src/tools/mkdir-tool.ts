import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { MkdirHandler } from '@/tools/mkdir/mkdir-handler.js';
import type { MkdirInput } from '@/tools/mkdir/mkdir-input.js';
import { MkdirSchema } from '@/tools/mkdir/mkdir-schema.js';

/** Tool specification for the `mkdir` tool. */
export class MkdirTool extends CatalogTool<MkdirInput> {
  public constructor() {
    super(new MkdirSchema(), new MkdirHandler());
  }
}
