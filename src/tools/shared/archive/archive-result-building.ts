import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Builds archive operation results from member names. */
export interface ArchiveResultBuilding {
  readonly build: (
    archive: string,
    names: Ro<readonly string[]>,
    list?: boolean,
  ) => ToolResult;
}
