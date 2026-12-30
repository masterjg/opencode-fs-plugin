import type { Budget as DdCopyBudget } from '@/tools/filesystem/create/dd/copy/budget.js';

/**
 * Completed dd transfer details.
 */
export interface Run {
  readonly block: number;
  readonly budget: DdCopyBudget;
  readonly chunks: readonly Buffer[];
  readonly copied: number;
  readonly outputPath?: string;
}
