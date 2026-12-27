import * as tar from 'tar-stream';
import { ArchiveInputByteReader } from '@/tools/shared/archive/require-tool-input.js';
import type { ArchiveInputReading } from '@/tools/shared/archive/archive-input-reading.js';
import type { ArchiveResultBuilding } from '@/tools/shared/archive/archive-result.js';
import type { ArchiveSourcePermissionChecking } from '@/tools/shared/archive/archive-source-permission-checking.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import type { MemberPathResolving } from '@/tools/shared/archive/member-path-resolving.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveMemberPathResolver } from '@/tools/shared/archive/safe-member-path.js';
import { SourceArchivePermissionChecker } from '@/tools/shared/archive/assert-archive-source-permissions.js';
import type { SourceMember } from '@/tools/shared/archive/source-member.js';
import type { TarArchiveCreating } from './tar-archive-creating.js';
import { TarArchiveFinalizer } from './finalize-tar-archive.js';
import type { TarArchiveFinalizing } from './tar-archive-finalizing.js';
import type { TarArchivePlan } from './tar-archive-plan.js';
import type { TarInput } from './tar-input.js';
import { TarMemberAppender } from './append-tar-members.js';
import type { TarMemberAppending } from './tar-member-appending.js';
import type { TarPathGranting } from './tar-path-granting.js';
import { TarPathPermissionGranter } from './grant-tar-path.js';
import { TarSourceCollector } from './collect-tar-sources.js';
import type { TarStreamHeaderCreating } from './tar-stream-header-creating.js';
import { TarStreamHeaderFactory } from './stream-tar-header.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { WorkspaceArchiveResultBuilder } from '@/tools/shared/archive/archive-result-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DEFAULT_MEMBER = 'stdin';

/** Creates tar archives from paths, inline text, or stdin bytes. */
export class TarArchiveCreator implements TarArchiveCreating {
  private readonly appender: Ro<TarMemberAppending> = new TarMemberAppender();

  private readonly defaultMember: string = DEFAULT_MEMBER;

  private readonly finalizer: Ro<TarArchiveFinalizing> = new TarArchiveFinalizer();

  private readonly headers: Ro<TarStreamHeaderCreating> = new TarStreamHeaderFactory();

  private readonly inputs: Ro<ArchiveInputReading> = new ArchiveInputByteReader();

  private readonly paths: Ro<MemberPathResolving> = new SafeArchiveMemberPathResolver();

  private readonly permissions: Ro<TarPathGranting> = new TarPathPermissionGranter();

  private readonly results: Ro<ArchiveResultBuilding> = new WorkspaceArchiveResultBuilder();

  private readonly sources: Ro<ArchiveSourcePermissionChecking> = new SourceArchivePermissionChecker();

  private readonly zero: number = ZERO;

  private static async createBase(ctx: Ro<RunContext>, input: Ro<TarInput>): Promise<string> {
    if (typeof input.directory === 'undefined') {
      return ctx.sandbox.root;
    }
    return (await ctx.sandbox.resolveFollow(input.directory)).full;
  }

  public async create(
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    io: Ro<IO>,
    plan: Ro<TarArchivePlan>,
  ): Promise<ToolResult> {
    const paths: readonly string[] | undefined = input.paths;
    if (typeof paths === 'undefined' || paths.length === this.zero) {
      return await this.createFromStream(
        ctx,
        input,
        io,
        plan,
      );
    }
    return await this.createFromPaths(
      ctx,
      input,
      paths,
      plan,
    );
  }

  private async createFromPaths(
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    paths: Ro<readonly string[]>,
    plan: Ro<TarArchivePlan>,
  ): Promise<ToolResult> {
    const base: string = await TarArchiveCreator.createBase(ctx, input);
    const members: SourceMember[] = await new TarSourceCollector().collect(
      ctx,
      paths,
      base,
      plan.excludes,
    );
    await this.sources.check(
      ctx,
      members,
      plan.archive,
    );
    return await this.writeMembers(
      ctx,
      input,
      plan,
      members,
    );
  }

  private async createFromStream(
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    io: Ro<IO>,
    plan: Ro<TarArchivePlan>,
  ): Promise<ToolResult> {
    const data: Buffer = await this.inputs.read(input, io);
    const name: string | undefined = this.paths.resolve(input.member ?? this.defaultMember);
    if (typeof name === 'undefined') {
      throw new FsError('member must not be empty.', 'invalid');
    }
    await this.permissions.grant(ctx, plan.archive);
    const pack: tar.Pack = tar.pack();
    const header: tar.Header = this.headers.create(name, data.length);
    pack.entry(header, data);
    await this.finalizer.finalize(
      ctx,
      plan,
      pack,
    );
    return this.results.build(
      input.archive,
      [header.name],
      input.verbose ?? false,
    );
  }

  private async writeMembers(
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    plan: Ro<TarArchivePlan>,
    members: Ro<readonly SourceMember[]>,
  ): Promise<ToolResult> {
    const pack: tar.Pack = tar.pack();
    const names: string[] = await this.appender.append(
      ctx,
      pack,
      members,
    );
    await this.finalizer.finalize(
      ctx,
      plan,
      pack,
    );
    return this.results.build(
      input.archive,
      names,
      input.verbose ?? false,
    );
  }
}
