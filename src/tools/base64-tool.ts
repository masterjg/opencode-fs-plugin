import { Base64Handler } from '@/tools/base64/base64-handler.js';
import type { Base64Input } from '@/tools/base64/base64-input.js';
import { Base64Schema } from '@/tools/base64/base64-schema.js';
import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';

/** Tool specification for the `base64` tool. */
export class Base64Tool extends CatalogTool<Base64Input> {
  public constructor() {
    super(new Base64Schema(), new Base64Handler());
  }
}
