import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { StringsHandler } from '@/tools/strings/strings-handler.js';
import type { StringsInput } from '@/tools/strings/strings-input.js';
import { StringsSchema } from '@/tools/strings/strings-schema.js';

/** Tool specification for the `strings` tool. */
export class StringsTool extends CatalogTool<StringsInput> {
  public constructor() {
    super(new StringsSchema(), new StringsHandler());
  }
}
