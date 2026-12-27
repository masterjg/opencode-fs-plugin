import type * as tar from 'tar-stream';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SourceMember } from '@/tools/shared/archive/source-member.js';

/** Appends resolved filesystem members to a tar pack stream. */
export interface TarMemberAppending {
  readonly append: (
    ctx: Ro<RunContext>,
    pack: Ro<tar.Pack>,
    members: Ro<readonly SourceMember[]>,
  ) => Promise<string[]>;
}
