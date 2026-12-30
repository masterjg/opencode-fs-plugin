import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as HashHandler } from '@/tools/filesystem/inspect/hash/handler.js';
import type { Input as HashInput } from '@/tools/filesystem/inspect/hash/input.js';
import { Schema as HashSchema } from '@/tools/filesystem/inspect/hash/schema.js';

/**
 * Tool specification for the `hash` tool.
 */
export class HashTool extends CatalogTool<HashInput> {
  public constructor() {
    super(new HashSchema(), new HashHandler());
  }
}
