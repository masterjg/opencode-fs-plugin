import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { CurlHandler } from '@/tools/curl/curl-handler.js';
import type { CurlInput } from '@/tools/curl/curl-input.js';
import { CurlSchema } from '@/tools/curl/curl-schema.js';

/** Tool specification for the `curl` tool. */
export class CurlTool extends CatalogTool<CurlInput> {
  public constructor() {
    super(new CurlSchema(), new CurlHandler());
  }
}
