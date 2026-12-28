import { CatalogTool } from '@/tools/shared/schema/catalog-tool.js';
import { UptimeHandler } from '@/tools/uptime/uptime-handler.js';
import type { UptimeInput } from '@/tools/uptime/uptime-input.js';
import { UptimeSchema } from '@/tools/uptime/uptime-schema.js';

/** Tool specification for the `uptime` tool. */
export class UptimeTool extends CatalogTool<UptimeInput> {
  public constructor() {
    super(new UptimeSchema(), new UptimeHandler());
  }
}
