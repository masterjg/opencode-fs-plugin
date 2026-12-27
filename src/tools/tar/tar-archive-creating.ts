import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TarArchivePlan } from './tar-archive-plan.js';
import type { TarInput } from './tar-input.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Creates tar archives from paths, inline text, or stdin bytes. */
export interface TarArchiveCreating {
  readonly create: (
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    io: Ro<IO>,
    plan: Ro<TarArchivePlan>,
  ) => Promise<ToolResult>;
}
