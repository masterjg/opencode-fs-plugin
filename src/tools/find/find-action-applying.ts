import type { FindAction } from './find-action.js';
import type { FindEntry } from './find-entry.js';
import type { FindInput } from './find-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Applies destructive find actions to matched entries. */
export interface FindActionApplying {
  readonly execute: (
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    action: Exclude<FindAction, 'print'>,
    entries: readonly Ro<FindEntry>[],
  ) => Promise<ToolResult>;
}
