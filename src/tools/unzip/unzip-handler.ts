import { ArchiveExtractionRootResolver } from '@/core/archive/archive-extraction-root-resolver.js';
import type { ArchiveFileReading } from '@/core/archive/archive-file-reading.js';
import type { ArchivePathGranting } from '@/core/archive/archive-path-granting.js';
import { ArchivePathPermissionGranter } from '@/core/archive/archive-path-permission-granter.js';
import type { ArchiveResultBuilding } from '@/core/archive/archive-result-building.js';
import { BufferZipOpener } from '@/core/archive/zip/buffer-zip-opener.js';
import type { ExtractionRootResolving } from '@/core/archive/extraction-root-resolving.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeArchiveFileReader } from '@/core/archive/runtime-archive-file-reader.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { UnzipInput } from './unzip-input.js';
import { WorkspaceArchiveResultBuilder } from '@/core/archive/workspace-archive-result-builder.js';
import type { ZipArchiveExtracting } from '../../core/archive/zip/zip-archive-extracting.js';
import { ZipArchiveExtractor } from '../../core/archive/zip/zip-archive-extractor.js';
import type { ZipArchiveOpening } from '@/core/archive/zip/zip-archive-opening.js';
import type { ZipContents } from '@/core/archive/zip/zip-contents.js';
import { ZipEntryPlanner } from '@/core/archive/zip/zip-entry-planner.js';
import { ZipMemberLister } from '../../core/archive/zip/zip-member-lister.js';
import type { ZipMemberListing } from '../../core/archive/zip/zip-member-listing.js';
import type { ZipPlanning } from '@/core/archive/zip/zip-planning.js';

/** Handler implementing the `unzip` tool. */
export class UnzipHandler implements ToolHandler<UnzipInput> {
  private readonly extractor: Ro<ZipArchiveExtracting> = new ZipArchiveExtractor();

  private readonly files: Ro<ArchiveFileReading> = new RuntimeArchiveFileReader();

  private readonly grants: Ro<ArchivePathGranting> = new ArchivePathPermissionGranter();

  private readonly lister: Ro<ZipMemberListing> = new ZipMemberLister();

  private readonly opener: Ro<ZipArchiveOpening> = new BufferZipOpener();

  private readonly planner: Ro<ZipPlanning> = new ZipEntryPlanner();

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
