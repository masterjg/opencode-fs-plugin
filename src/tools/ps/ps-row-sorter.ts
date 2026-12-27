import type { ProcessInfo } from '@/tools/shared/process/process-info.js';
import type { PsInput } from '@/tools/ps/ps-input.js';

/** Sorts process rows by the requested key. */
export interface PsRowSorter {
  readonly sort: (
    rows: readonly ProcessInfo[],
    sortBy: NonNullable<PsInput['sortBy']>,
  ) => ProcessInfo[];
}
