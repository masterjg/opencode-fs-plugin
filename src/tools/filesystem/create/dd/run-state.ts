import type { Budget as DdCopyBudget } from '@/tools/filesystem/create/dd/copy/budget.js';
import type { Result as DdCopyResult } from '@/tools/filesystem/create/dd/copy/result.js';

/**
 * Intermediate dd transfer state before output formatting.
 */
export interface RunState {
  readonly block: number;
  readonly budget: DdCopyBudget;
  readonly copied: DdCopyResult;
}
