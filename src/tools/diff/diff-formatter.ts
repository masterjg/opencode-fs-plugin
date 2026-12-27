import type { BigIntStats, Stats } from 'node:fs';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Builds diff results and classifies operand boundary kinds. */
export interface DiffFormatter {
  readonly boundaryKind: (stats: Ro<Stats | BigIntStats | undefined>) => 'directory' | 'file';
  readonly result: (equal: boolean, message?: string) => ToolResult;
}
