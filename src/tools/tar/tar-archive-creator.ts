import * as tar from 'tar-stream';
import type { ArchiveInlineMember } from '@/tools/shared/archive/archive-inline-member.js';
import type { ArchiveResultBuilding } from '@/tools/shared/archive/archive-result-building.js';
import type { ArchiveSourcePermissionChecking } from '@/tools/shared/archive/archive-source-permission-checking.js';
import { InlineArchiveMemberReader } from '@/tools/shared/archive/inline-archive-member-reader.js';
import type { InlineMemberReading } from '@/tools/shared/archive/inline-member-reading.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SourceArchivePermissionChecker } from '@/tools/shared/archive/source-archive-permission-checker.js';
import type { SourceMember } from '@/tools/shared/archive/source-member.js';
import type { TarArchiveCreating } from './tar-archive-creating.js';
import { TarArchiveFinalizer } from './tar-archive-finalizer.js';
import type { TarArchiveFinalizing } from './tar-archive-finalizing.js';
import type { TarArchivePlan } from './tar-archive-plan.js';
import type { TarInput } from './tar-input.js';
import { TarMemberAppender } from './tar-member-appender.js';
import type { TarMemberAppending } from './tar-member-appending.js';
import { TarSourceCollector } from './tar-source-collector.js';
import type { TarStreamHeaderCreating } from './tar-stream-header-creating.js';
import { TarStreamHeaderFactory } from './tar-stream-header-factory.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { WorkspaceArchiveResultBuilder } from '@/tools/shared/archive/workspace-archive-result-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

interface StreamCreationRequest {
  readonly input: Ro<TarInput>;
  readonly io: Ro<IO>;
  readonly plan: Ro<TarArchivePlan>;
}

/** Creates tar archives from paths, inline text, or stdin bytes. */
export class TarArchiveCreator implements TarArchiveCreating {
  private readonly appender: Ro<TarMemberAppending> = new TarMemberAppender();

  private readonly finalizer: Ro<TarArchiveFinalizing> = new TarArchiveFinalizer();

  private readonly headers: Ro<TarStreamHeaderCreating> = new TarStreamHeaderFactory();

  private readonly members: Ro<InlineMemberReading> = new InlineArchiveMemberReader();

  private readonly results: Ro<ArchiveResultBuilding> = new WorkspaceArchiveResultBuilder();

  private readonly sources: Ro<ArchiveSourcePermissionChecking> = new SourceArchivePermissionChecker();

  private readonly zero: number = ZERO;

  private static async createBase(ctx: Ro<RunContext>, input: Ro<TarInput>): Promise<string> {
    if (typeof input.directory === 'undefined') {
      return ctx.sandbox.root;
    }
    return (await ctx.sandbox.resolveFollow(input.directory)).full;
  }

  public readonly create: TarArchiveCreating['create'] = async (
    ctx,
    input,
    io,
    plan,
  ): Promise<ToolResult> => {
    const paths: readonly string[] | undefined = input.paths;
    if (typeof paths === 'undefined' || paths.length === this.zero) {
      return await this.createFromStream(ctx, {
        input,
        io,
        plan,
      });
    }
    return await this.createFromPaths(
      ctx,
      input,
      paths,
      plan,
    );
  };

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
    request: Ro<StreamCreationRequest>,
  ): Promise<ToolResult> {
    const {
      input,
      io,
      plan,
    } = request;
    const member: ArchiveInlineMember = await this.members.read(ctx, {
      archive: plan.archive,
      input: input.input,
      io,
      member: input.member,
    });
    const pack: tar.Pack = tar.pack();
    const header: tar.Header = this.headers.create(member.name, member.data.length);
    pack.entry(header, member.data);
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
