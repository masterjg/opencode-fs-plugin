import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { HashHandler } from '@/tools/filesystem/inspect/hash/handler.js';
import type { HashInput } from '@/tools/filesystem/inspect/hash/input.js';
import { HashSchema } from '@/tools/filesystem/inspect/hash/schema.js';

/** Tool specification for the `hash` tool. */
export class HashTool extends CatalogTool<HashInput> {
  public constructor() {
    super(new HashSchema(), new HashHandler());
  }
}
