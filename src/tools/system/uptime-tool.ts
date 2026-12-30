import { Tool as CatalogTool } from '@/core/schema/catalog/tool.js';
import { Handler as UptimeHandler } from '@/tools/system/uptime/handler.js';
import type { Input as UptimeInput } from '@/tools/system/uptime/input.js';
import { Schema as UptimeSchema } from '@/tools/system/uptime/schema.js';

/**
 * Tool specification for the `uptime` tool.
 */
export class UptimeTool extends CatalogTool<UptimeInput> {
  public constructor() {
    super(new UptimeSchema(), new UptimeHandler());
  }
}
