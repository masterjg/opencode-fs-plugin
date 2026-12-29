import { CatalogTool } from '@/core/schema/catalog/tool.js';
import { UptimeHandler } from '@/tools/system/uptime/handler.js';
import type { UptimeInput } from '@/tools/system/uptime/input.js';
import { UptimeSchema } from '@/tools/system/uptime/schema.js';

/** Tool specification for the `uptime` tool. */
export class UptimeTool extends CatalogTool<UptimeInput> {
  public constructor() {
    super(new UptimeSchema(), new UptimeHandler());
  }
}
