import type { ArInput } from './ar-input.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Creates a Unix ar archive from selected source paths. */
export interface ArArchiveCreating {
  readonly create: (
    ctx: Ro<RunContext>,
    input: Ro<ArInput>,
    archive: Ro<ResolvedTarget>,
  ) => Promise<ToolResult>;
}
