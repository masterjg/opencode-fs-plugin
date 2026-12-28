import type { DdCopyBudget } from './dd-copy-budget.js';

/** Completed dd transfer details. */
export interface DdRun {
  readonly block: number;
  readonly budget: DdCopyBudget;
  readonly chunks: readonly Buffer[];
  readonly copied: number;
  readonly outputPath?: string;
}
