import type * as tar from 'tar-stream';
import type { ArchiveEntryKind } from '@/tools/shared/archive/archive-entry-kind.js';
import type { ArchiveEntryMaterializing } from '@/tools/shared/archive/archive-entry-materializing.js';
import { ArchiveExtractionRootResolver } from '@/tools/shared/archive/extraction-root.js';
import type { ArchiveResultBuilding } from '@/tools/shared/archive/archive-result.js';
import type { ArchiveTargetPlanning } from '@/tools/shared/archive/archive-target-planning.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import type { ExtractionRootResolving } from '@/tools/shared/archive/extraction-root-resolving.js';
import { FileSystemArchiveMaterializer } from '@/tools/shared/archive/materialize-archive-entry.js';
import type { FsErrorNormalizing } from '@/tools/shared/archive/fs-error-normalizing.js';
import { FsErrorNormalizingRunner } from '@/tools/shared/archive/with-fs-errors.js';
import type { MemberPathResolving } from '@/tools/shared/archive/member-path-resolving.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { PlannedExtractionRunner } from '@/tools/shared/archive/run-archive-extraction.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveMemberPathResolver } from '@/tools/shared/archive/safe-member-path.js';
import { SafeArchiveTargetPlanner } from '@/tools/shared/archive/plan-archive-target.js';
import type { TarArchiveExtracting } from './tar-archive-extracting.js';
import { TarEntryIterator } from './each-tar-entry.js';
import type { TarEntryWalking } from './tar-entry-walking.js';
import type { TarInput } from './tar-input.js';
import type { TarPlannedEntry } from './tar-planned-entry.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { WorkspaceArchiveResultBuilder } from '@/tools/shared/archive/archive-result-builder.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DIRECTORY = 'directory';
const SYMLINK = 'symlink';

/** Extracts tar archives through planning, permission checks, and materialization. */
export class TarArchiveExtractor implements TarArchiveExtracting {
  private readonly directoryKind = DIRECTORY;

  private readonly entries: Ro<TarEntryWalking> = new TarEntryIterator();

  private readonly fs: Ro<FsErrorNormalizing> = new FsErrorNormalizingRunner();

  private readonly materializer: Ro<ArchiveEntryMaterializing> = new FileSystemArchiveMaterializer();

  private readonly paths: Ro<MemberPathResolving> = new SafeArchiveMemberPathResolver();

  private readonly planner: Ro<ArchiveTargetPlanning> = new SafeArchiveTargetPlanner();

  private readonly results: Ro<ArchiveResultBuilding> = new WorkspaceArchiveResultBuilder();

  private readonly roots: Ro<ExtractionRootResolving> = new ArchiveExtractionRootResolver();

  private readonly symlinkKind = SYMLINK;

  private readonly zero: number = ZERO;

  public async extract(
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    buffer: Buf,
  ): Promise<ToolResult> {
    const destTarget: ResolvedTarget = await this.roots.resolve(ctx, input.directory);
    const planned: TarPlannedEntry[] = await this.planEntries(
      ctx,
      destTarget.full,
      buffer,
      input,
    );
    const names: string[] = await this.extractPlanned(
      ctx,
      destTarget,
      planned,
    );
    return this.results.build(input.archive, names);
  }

  private async ensureDirectory(ctx: Ro<RunContext>, destRoot: string): Promise<void> {
    try {
      await ctx.sandbox.lstat(destRoot);
    } catch {
      await this.fs.run(
        async (): Promise<unknown> => await ctx.runtime.fs.mkdir(destRoot, { recursive: true }),
      );
    }
  }

  private entryKind(header: Ro<tar.Header>): ArchiveEntryKind {
    if (header.type === this.directoryKind) {
      return 'directory';
    }
    if (header.type === this.symlinkKind) {
      return 'symlink';
    }
    return 'file';
  }

  private async extractPlanned(
    ctx: Ro<RunContext>,
    destTarget: Ro<ResolvedTarget>,
    planned: Ro<readonly TarPlannedEntry[]>,
  ): Promise<string[]> {
    const extraction: PlannedExtractionRunner = new PlannedExtractionRunner();
    return await extraction.run(ctx, {
      modeOf: (item: Ro<TarPlannedEntry>): number => item.header.mode,
      nameOf: (item: Ro<TarPlannedEntry>): string => item.name,
      plan: async (item: Ro<TarPlannedEntry>): Promise<TarPlannedEntry> => await Promise.resolve(item),
      prepare: async (): Promise<void> => await this.ensureDirectory(ctx, destTarget.full),
      root: destTarget,
      sources: planned,
      write: async (item: Ro<TarPlannedEntry>): Promise<void> => {
        await this.materializer.materialize(ctx, {
          data: item.data,
          kind: item.kind,
          linkname: item.header.linkname,
          mode: item.header.mode,
          target: item.target,
        });
      },
    });
  }

  private async planEntries(
    ctx: Ro<RunContext>,
    destRoot: string,
    buffer: Buf,
    input: Ro<TarInput>,
  ): Promise<TarPlannedEntry[]> {
    const planned: TarPlannedEntry[] = [];
    await this.entries.walk(ctx, buffer, async (
      header: Ro<tar.Header>,
      data: Buf,
    ): Promise<void> => {
      const item: TarPlannedEntry | undefined = await this.plannedEntry(
        ctx,
        destRoot,
        header,
        data,
        input,
      );
      if (typeof item !== 'undefined') {
        planned.push(item);
      }
    });
    return planned;
  }

  private async plannedEntry(
    ctx: Ro<RunContext>,
    destRoot: string,
    header: Ro<tar.Header>,
    data: Buf,
    input: Ro<TarInput>,
  ): Promise<TarPlannedEntry | undefined> {
    const name: string | undefined = this.paths.resolve(
      header.name,
      input.stripComponents ?? this.zero,
    );
    if (typeof name === 'undefined') {
      return NO_VALUE;
    }
    const kind: ArchiveEntryKind = this.entryKind(header);
    const target: ResolvedTarget = await this.planner.plan(
      ctx,
      destRoot,
      name,
      kind,
      header.linkname,
    );
    return {
      data,
      header,
      kind,
      name,
      target,
    };
  }
}
