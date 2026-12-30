import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as DateHandler } from '@/tools/system/date/handler.js';
import type { Input as DateInput } from '@/tools/system/date/input.js';
import { Schema as DateSchema } from '@/tools/system/date/schema.js';

/**
 * Tool specification for the `date` tool.
 */
export class DateTool extends CatalogTool<DateInput> {
  public constructor() {
    super(new DateSchema(), new DateHandler());
  }
}
