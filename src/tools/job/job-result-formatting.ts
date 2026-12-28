import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Builds JSON and text results for job control responses. */
export interface JobResultFormatting {
  readonly json: (value: object, metadata: Ro<Record<string, unknown>>) => ToolResult;
  readonly text: (content: string, metadata: Ro<Record<string, unknown>>) => ToolResult;
}
