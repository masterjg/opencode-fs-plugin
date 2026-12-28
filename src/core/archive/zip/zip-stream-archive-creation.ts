import type { IO } from '@/core/contracts/io.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ZipCreationInput } from './zip-creation-input.js';

/** Creates a ZIP archive from inline text or stdin bytes. */
export interface ZipStreamArchiveCreation {
  readonly create: (
    ctx: Ro<RunContext>,
    input: Ro<ZipCreationInput>,
    io: Ro<IO>,
    archive: Ro<ResolvedTarget>,
  ) => Promise<ToolResult>;
}
