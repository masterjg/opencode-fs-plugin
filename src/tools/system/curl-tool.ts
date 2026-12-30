import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as CurlHandler } from '@/tools/system/curl/handler.js';
import type { Input as CurlInput } from '@/tools/system/curl/input.js';
import { Schema as CurlSchema } from '@/tools/system/curl/schema.js';

/**
 * Tool specification for the `curl` tool.
 */
export class CurlTool extends CatalogTool<CurlInput> {
  public constructor() {
    super(new CurlSchema(), new CurlHandler());
  }
}
