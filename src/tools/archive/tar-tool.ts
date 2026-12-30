import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as TarHandler } from '@/tools/archive/tar/handler.js';
import type { Input as TarInput } from '@/tools/archive/tar/input.js';
import { Schema as TarSchema } from '@/tools/archive/tar/schema.js';

/**
 * Tool specification for the `tar` tool.
 */
export class TarTool extends CatalogTool<TarInput> {
  public constructor() {
    super(new TarSchema(), new TarHandler());
  }
}
