import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as MvHandler } from '@/tools/filesystem/create/mv/handler.js';
import type { Input as MvInput } from '@/tools/filesystem/create/mv/input.js';
import { Schema as MvSchema } from '@/tools/filesystem/create/mv/schema.js';

/**
 * Tool specification for the `mv` tool.
 */
export class MvTool extends CatalogTool<MvInput> {
  public constructor() {
    super(new MvSchema(), new MvHandler());
  }
}
