import { ArchiveExtractionRootResolver } from '@/tools/shared/archive/extraction-root.js';
import type { ArchiveFileReading } from '@/tools/shared/archive/archive-file-reading.js';
import type { ArchivePathGranting } from '@/tools/shared/archive/archive-path-granting.js';
import { ArchivePathPermissionGranter } from '@/tools/shared/archive/grant-archive-path.js';
import type { ArchiveResultBuilding } from '@/tools/shared/archive/archive-result.js';
import { BufferZipOpener } from '@/tools/shared/zip/open-zip.js';
import type { ExtractionRootResolving } from '@/tools/shared/archive/extraction-root-resolving.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeArchiveFileReader } from '@/tools/shared/archive/read-archive-file.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { UnzipInput } from './unzip-input.js';
import type { UnzipPlanning } from './plan-unzip.js';
import { WorkspaceArchiveResultBuilder } from '@/tools/shared/archive/archive-result-builder.js';
import type { ZipArchiveExtracting } from './zip-archive-extracting.js';
import { ZipArchiveExtractor } from './extract-zip-archive.js';
import type { ZipArchiveOpening } from '@/tools/shared/zip/zip-archive-opening.js';
import type { ZipContents } from '@/tools/shared/zip/zip-contents.js';
import { ZipEntryPlanner } from '@/tools/shared/zip/plan-zip-entries.js';
import { ZipMemberLister } from './list-zip-members.js';
import type { ZipMemberListing } from './zip-member-listing.js';

/** Handler implementing the `unzip` tool. */
export class UnzipHandler implements ToolHandler<UnzipInput> {
  private readonly extractor: Ro<ZipArchiveExtracting> = new ZipArchiveExtractor();

  private readonly files: Ro<ArchiveFileReading> = new RuntimeArchiveFileReader();

  private readonly grants: Ro<ArchivePathGranting> = new ArchivePathPermissionGranter();

  private readonly lister: Ro<ZipMemberListing> = new ZipMemberLister();

  private readonly opener: Ro<ZipArchiveOpening> = new BufferZipOpener();

  private readonly planner: Ro<UnzipPlanning> = new ZipEntryPlanner();

  private readonly results: Ro<ArchiveResultBuilding> = new WorkspaceArchiveResultBuilder();

  private readonly roots: Ro<ExtractionRootResolving> = new ArchiveExtractionRootResolver();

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
