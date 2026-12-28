import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { CpioInput } from './cpio-input.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

/** Builds cpio members from filesystem paths or stdin bytes. */
export interface CpioMemberBuilding {
  readonly buildPath: (
    ctx: Ro<RunContext>,
    full: string,
    name: string,
    stats: Ro<Stats>,
  ) => Promise<ArchiveMember>;
  readonly buildStdin: (
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    io: Ro<IO>,
  ) => Promise<ArchiveMember>;
}
