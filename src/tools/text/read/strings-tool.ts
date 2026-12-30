import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as StringsHandler } from '@/tools/text/read/strings/handler.js';
import type { Input as StringsInput } from '@/tools/text/read/strings/input.js';
import { Schema as StringsSchema } from '@/tools/text/read/strings/schema.js';

/**
 * Tool specification for the `strings` tool.
 */
export class StringsTool extends CatalogTool<StringsInput> {
  public constructor() {
    super(new StringsSchema(), new StringsHandler());
  }
}
