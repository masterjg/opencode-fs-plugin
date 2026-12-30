import { Handler as Base64Handler } from '@/tools/text/transform/base64/handler.js';
import type { Input as Base64Input } from '@/tools/text/transform/base64/input.js';
import { Schema as Base64Schema } from '@/tools/text/transform/base64/schema.js';
import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';

/**
 * Tool specification for the `base64` tool.
 */
export class Base64Tool extends CatalogTool<Base64Input> {
  public constructor() {
    super(new Base64Schema(), new Base64Handler());
  }
}
