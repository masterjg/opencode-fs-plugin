import type { Ro } from '@/core/support/readonly/ro.js';
import type { SortInput } from './sort-input.js';
import type { SortKeySpec } from './sort-key-spec.js';
import type { SortRowsFunction } from './sort-rows-function.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Reads sort records and orders or checks them. */
export interface SortOrdering {
  readonly checkRows: SortRowsFunction<ToolResult>;
  readonly parseKeys: (input: Ro<SortInput>) => SortKeySpec[] | undefined;
  readonly readRecords: (stream: Ro<AsyncIterable<Buffer>>, separator: string) => Promise<string[]>;
  readonly sortedRows: SortRowsFunction<string[]>;
}
