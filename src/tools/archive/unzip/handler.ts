import { RootResolver as ArchiveExtractionRootResolver } from '@/core/archive/extraction/root-resolver.js';
import {
  PathPermissionGranter as ArchivePathPermissionGranter,
} from '@/core/archive/checks/path-permission-granter.js';
import { BufferZipOpener } from '@/core/archive/zip/reading/buffer-zip-opener.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeArchiveFileReader } from '@/core/archive/members/runtime-archive-file-reader.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Input as UnzipInput } from '@/tools/archive/unzip/input.js';
import { WorkspaceArchiveResultBuilder } from '@/core/archive/shared/workspace-archive-result-builder.js';
import { ArchiveExtractor as ZipArchiveExtractor } from '@/core/archive/zip/reading/archive-extractor.js';
import type { Contents as ZipContents } from '@/core/archive/zip/reading/contents.js';
import { EntryPlanner as ZipEntryPlanner } from '@/core/archive/zip/writing/entries/entry-planner.js';
import { MemberLister as ZipMemberLister } from '@/core/archive/zip/reading/member-lister.js';

/**
 * Handler implementing the `unzip` tool.
 */
export class Handler implements ToolHandler<UnzipInput> {
  private readonly extractor: ZipArchiveExtractor = new ZipArchiveExtractor();

  private readonly files: RuntimeArchiveFileReader = new RuntimeArchiveFileReader();

  private readonly grants: ArchivePathPermissionGranter = new ArchivePathPermissionGranter();

  private readonly lister: ZipMemberLister = new ZipMemberLister();

  private readonly opener: BufferZipOpener = new BufferZipOpener();

  private readonly planner: ZipEntryPlanner = new ZipEntryPlanner();

  private readonly results: WorkspaceArchiveResultBuilder = new WorkspaceArchiveResultBuilder();

  private readonly roots: ArchiveExtractionRootResolver = new ArchiveExtractionRootResolver();

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<UnzipInput>): Promise<ToolResult> {
    const archive: ResolvedTarget = await ctx.sandbox.resolveFollow(input.archive);
    await this.grants.grant(ctx, archive);
    const buffer: Buffer = await this.files.read(ctx, archive.full);
    const zip: Ro<ZipContents> = await this.opener.open(buffer);
    const rootTarget: ResolvedTarget = await this.roots.resolve(ctx, input.directory);
    if (input.mode === 'list') {
      return this.lister.list(
        ctx,
        input.archive,
        zip.entries,
      );
    }
    const planned = await this.planner.plan(
      ctx,
      zip,
      input,
      rootTarget.full,
    );
    const names: string[] = await this.extractor.extract(
      ctx,
      zip,
      rootTarget,
      planned,
    );
    zip.file.close();
    return this.results.build(input.archive, names);
  }
}
