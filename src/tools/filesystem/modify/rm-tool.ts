import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as RmHandler } from '@/tools/filesystem/modify/rm/handler.js';
import type { Input as RmInput } from '@/tools/filesystem/modify/rm/input.js';
import { Schema as RmSchema } from '@/tools/filesystem/modify/rm/schema.js';

/**
 * Tool specification for the `rm` tool.
 */
export class RmTool extends CatalogTool<RmInput> {
  public constructor() {
    super(new RmSchema(), new RmHandler());
  }
}
