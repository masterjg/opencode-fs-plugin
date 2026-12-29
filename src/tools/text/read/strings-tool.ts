import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { StringsHandler } from '@/tools/text/read/strings/handler.js';
import type { StringsInput } from '@/tools/text/read/strings/input.js';
import { StringsSchema } from '@/tools/text/read/strings/schema.js';

/** Tool specification for the `strings` tool. */
export class StringsTool extends CatalogTool<StringsInput> {
  public constructor() {
    super(new StringsSchema(), new StringsHandler());
  }
}
