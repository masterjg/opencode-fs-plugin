import type { Ro } from '@/core/support/readonly/ro.js';
import type { SortInput } from './sort-input.js';
import type { SortKeySpec } from './sort-key.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Reads sort records and orders or checks them. */
export interface SortOrdering {
  readonly checkRows: (
    rows: Ro<string[]>,
    input: Ro<SortInput>,
    keys: Ro<SortKeySpec[]> | undefined,
  ) => ToolResult;
  readonly parseKeys: (input: Ro<SortInput>) => SortKeySpec[] | undefined;
  readonly readRecords: (stream: Ro<AsyncIterable<Buffer>>, separator: string) => Promise<string[]>;
  readonly sortedRows: (
    rows: Ro<string[]>,
    input: Ro<SortInput>,
    keys: Ro<SortKeySpec[]> | undefined,
  ) => string[];
}
