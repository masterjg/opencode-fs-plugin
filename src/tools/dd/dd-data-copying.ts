import type { DdCopyBudget } from './dd-copy-budget.js';
import type { DdCopyResult } from './dd-copy-result.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Copies dd block budgets and reads block-aligned file chunks. */
export interface DdDataCopying {
  readonly copy: (
    source: Ro<AsyncIterable<Buffer>>,
    budget: Ro<DdCopyBudget>,
    signal: Ro<AbortSignal>,
  ) => Promise<DdCopyResult>;
  readonly fileChunks: (
    ctx: Ro<RunContext>,
    full: string,
    block: number,
  ) => AsyncGenerator<Buffer>;
}
