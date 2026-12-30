
import type { Member as ArchiveInlineMember } from '@/core/archive/inline/member.js';
import { InputByteReader as ArchiveInputByteReader } from '@/core/archive/members/input-byte-reader.js';
import {
  PathPermissionGranter as ArchivePathPermissionGranter,
} from '@/core/archive/checks/path-permission-granter.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { MemberRequest as InlineMemberRequest } from '@/core/archive/inline/member-request.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import {
  ArchiveMemberPathResolver as SafeArchiveMemberPathResolver,
} from '@/core/archive/safe/archive-member-path-resolver.js';

const DEFAULT_MEMBER = 'stdin';

/**
 * Reads inline or stdin bytes, validates the member name, and grants output access.
 */
export class ArchiveMemberReader {
  private readonly defaultMember: string = DEFAULT_MEMBER;

  private readonly inputs: ArchiveInputByteReader = new ArchiveInputByteReader();

  private readonly paths: SafeArchiveMemberPathResolver = new SafeArchiveMemberPathResolver();

  private readonly permissions: ArchivePathPermissionGranter = new ArchivePathPermissionGranter();

  /**
   * Reads the configured value.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @returns The resulting value.
   */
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
