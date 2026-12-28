import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { HashHandler } from '@/tools/hash/hash-handler.js';
import type { HashInput } from '@/tools/hash/hash-input.js';
import { HashSchema } from '@/tools/hash/hash-schema.js';

/** Tool specification for the `hash` tool. */
export class HashTool extends CatalogTool<HashInput> {
  public constructor() {
    super(new HashSchema(), new HashHandler());
  }
}
