import type { ArchiveCreateInputReading } from './archive-create-input-reading.js';
import type { ArchiveInlineMember } from './archive-inline-member.js';
import { ArchiveInputByteReader } from './archive-input-byte-reader.js';
import type { ArchivePathGranting } from './archive-path-granting.js';
import { ArchivePathPermissionGranter } from './archive-path-permission-granter.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { InlineMemberReading } from './inline-member-reading.js';
import type { InlineMemberRequest } from './inline-member-request.js';
import type { MemberPathResolving } from './member-path-resolving.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveMemberPathResolver } from './safe-archive-member-path-resolver.js';

const DEFAULT_MEMBER = 'stdin';

/** Reads inline or stdin bytes, validates the member name, and grants output access. */
export class InlineArchiveMemberReader implements InlineMemberReading {
  private readonly defaultMember: string = DEFAULT_MEMBER;

  private readonly inputs: Ro<ArchiveCreateInputReading> = new ArchiveInputByteReader();

  private readonly paths: Ro<MemberPathResolving> = new SafeArchiveMemberPathResolver();

  private readonly permissions: Ro<ArchivePathGranting> = new ArchivePathPermissionGranter();

  public async read(
    ctx: Ro<RunContext>,
    request: Ro<InlineMemberRequest>,
  ): Promise<ArchiveInlineMember> {
    const data: Buffer = await this.inputs.read(request, request.io);
    const name: string | undefined = this.paths.resolve(request.member ?? this.defaultMember);
    if (typeof name === 'undefined') {
      throw new FsError('member must not be empty.', 'invalid');
    }
    await this.permissions.grant(ctx, request.archive);
    return {
      data,
      name,
    };
  }
}
