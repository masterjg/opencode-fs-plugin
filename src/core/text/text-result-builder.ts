import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Builds text tool results from rendered output rows. */
export interface TextResultBuilder {
  readonly build: (
    rows: readonly string[],
    metadata?: Ro<Record<string, unknown>>,
  ) => ToolResult;
}
