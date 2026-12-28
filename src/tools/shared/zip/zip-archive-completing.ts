import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ZipCreationInput } from './zip-creation-input.js';
import type { ZipWriter } from './zip-writer.js';

/** Writes a finished ZIP stream and builds its creation result. */
export interface ZipArchiveCompleting {
  readonly complete: (
    ctx: Ro<RunContext>,
    writer: Ro<ZipWriter>,
    archive: Ro<ResolvedTarget>,
    input: Ro<ZipCreationInput>,
    members: number,
  ) => Promise<ToolResult>;
}
