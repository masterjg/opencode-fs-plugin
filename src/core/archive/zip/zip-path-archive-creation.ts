import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ZipCreationInput } from './zip-creation-input.js';
import type { ZipMember } from './zip-member.js';

/** Creates a ZIP archive from collected filesystem members. */
export interface ZipPathArchiveCreation {
  readonly create: (
    ctx: Ro<RunContext>,
    input: Ro<ZipCreationInput>,
    members: Ro<readonly ZipMember[]>,
    archive: Ro<ResolvedTarget>,
  ) => Promise<ToolResult>;
}
