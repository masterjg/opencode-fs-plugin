import * as tar from 'tar-stream';
import type { Member as ArchiveInlineMember } from '@/core/archive/inline/member.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ArchiveMemberReader as InlineArchiveMemberReader } from '@/core/archive/inline/archive-member-reader.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SourceArchivePermissionChecker } from '@/core/archive/checks/source-archive-permission-checker.js';
import type { SourceMember } from '@/core/archive/members/source-member.js';
import { Finalizer as TarArchiveFinalizer } from '@/tools/archive/tar/archive/finalizer.js';
import type { Plan as TarArchivePlan } from '@/tools/archive/tar/archive/plan.js';
import type { Input as TarInput } from '@/tools/archive/tar/input.js';
import { MemberAppender as TarMemberAppender } from '@/tools/archive/tar/member-appender.js';
import { SourceCollector as TarSourceCollector } from '@/tools/archive/tar/source-collector.js';
import { StreamHeaderFactory as TarStreamHeaderFactory } from '@/tools/archive/tar/stream-header-factory.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { WorkspaceArchiveResultBuilder } from '@/core/archive/shared/workspace-archive-result-builder.js';

interface StreamCreationRequest {
  readonly input: Ro<TarInput>;
  readonly io: Ro<IO>;
  readonly plan: Ro<TarArchivePlan>;
}

/**
 * Creates tar archives from paths, inline text, or stdin bytes.
 */
export class Creator {
  private readonly appender: TarMemberAppender = new TarMemberAppender();

  private readonly finalizer: TarArchiveFinalizer = new TarArchiveFinalizer();

  private readonly headers: TarStreamHeaderFactory = new TarStreamHeaderFactory();

  private readonly members: InlineArchiveMemberReader = new InlineArchiveMemberReader();

  private readonly results: WorkspaceArchiveResultBuilder = new WorkspaceArchiveResultBuilder();

  private readonly sources: SourceArchivePermissionChecker = new SourceArchivePermissionChecker();

  /**
   * Creates the base.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static async createBase(ctx: Ro<RunContext>, input: Ro<TarInput>): Promise<string> {
    if (typeof input.directory === 'undefined') {
      return ctx.sandbox.root;
    }
    return (await ctx.sandbox.resolveFollow(input.directory)).full;
  }

  /**
   * Creates the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @param plan The plan input.
   * @returns The resulting value.
   */
  public readonly create: (
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    io: Ro<IO>,
    plan: Ro<TarArchivePlan>,
  ) => Promise<ToolResult> = async (
    ctx,
    input,
    io,
    plan,
  ): Promise<ToolResult> => {
    const paths: readonly string[] | undefined = input.paths;
    if (typeof paths === 'undefined' || paths.length === CollectionSizes.empty) {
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

  /**
   * Creates the from paths.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param paths The paths input.
   * @param plan The plan input.
   * @returns The resulting value.
   */
  private async createFromPaths(
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    paths: Ro<readonly string[]>,
    plan: Ro<TarArchivePlan>,
  ): Promise<ToolResult> {
    const base: string = await Creator.createBase(ctx, input);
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

  /**
   * Creates the from stream.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @returns The resulting value.
   */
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

  /**
   * Writes the members.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param plan The plan input.
   * @param members The members input.
   * @returns The resulting value.
   */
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
