import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as PsHandler } from '@/tools/system/ps/handler.js';
import type { Input as PsInput } from '@/tools/system/ps/input.js';
import { Schema as PsSchema } from '@/tools/system/ps/schema.js';

/**
 * Tool specification for the `ps` tool.
 */
export class PsTool extends CatalogTool<PsInput> {
  public constructor() {
    super(new PsSchema(), new PsHandler());
  }
}
