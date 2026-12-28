import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ZipMember } from './zip-member.js';
import type { ZipWriter } from './zip-writer.js';

/** Appends resolved filesystem members to a streaming ZIP writer. */
export interface ZipMemberAppending {
  readonly add: (
    ctx: Ro<RunContext>,
    writer: Ro<ZipWriter>,
    members: Ro<readonly ZipMember[]>,
    level: number,
  ) => Promise<void>;
}
