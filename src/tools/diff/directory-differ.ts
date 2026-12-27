import type { DiffInput } from './diff-input.js';
import type { DiffTargets } from './diff-targets.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Compares two directory operands into a diff tool result. */
export interface DirectoryDiffer {
  readonly compare: (
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    targets: Ro<DiffTargets>,
  ) => Promise<ToolResult>;
}
