import type * as tar from 'tar-stream';

import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';

import type { Buf } from '@/core/support/readonly/buf.js';
import { FileSystemArchiveMaterializer } from '@/core/archive/extraction/file-system-archive-materializer.js';

import { NO_VALUE } from '@/core/support/no-value.js';
import { NormalizingArchiveDirectoryMaker } from '@/core/archive/extraction/normalizing-archive-directory-maker.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import {
  ArchiveExtractionPipeline as SafeArchiveExtractionPipeline,
} from '@/core/archive/safe/archive-extraction-pipeline.js';
import {
  ArchiveMemberPathResolver as SafeArchiveMemberPathResolver,
} from '@/core/archive/safe/archive-member-path-resolver.js';

import { EntryIterator as TarEntryIterator } from '../entry-iterator.js';

import type { Input as TarInput } from '../input.js';
import type { PlannedEntry as TarPlannedEntry } from '../planned-entry.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { WorkspaceArchiveResultBuilder } from '@/core/archive/shared/workspace-archive-result-builder.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const DIRECTORY = 'directory';
const SYMLINK = 'symlink';

/** Extracts tar archives through planning, permission checks, and materialization. */
export class Extractor {
  private readonly directories: NormalizingArchiveDirectoryMaker = new NormalizingArchiveDirectoryMaker();

  private readonly directoryKind = DIRECTORY;

  private readonly entries: TarEntryIterator = new TarEntryIterator();

  private readonly materializer: FileSystemArchiveMaterializer = new FileSystemArchiveMaterializer();

  private readonly paths: SafeArchiveMemberPathResolver = new SafeArchiveMemberPathResolver();

  private readonly planning: SafeArchiveExtractionPipeline = new SafeArchiveExtractionPipeline();

  private readonly results: WorkspaceArchiveResultBuilder = new WorkspaceArchiveResultBuilder();

  private readonly symlinkKind = SYMLINK;

  private readonly zero: number = ZERO;

  public async extract(
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    buffer: Buf,
  ): Promise<ToolResult> {
    const destTarget: ResolvedTarget = await this.planning.roots.resolve(ctx, input.directory);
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
      await this.directories.make(ctx, destRoot);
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
    return await this.planning.extraction.run(ctx, {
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
    const target: ResolvedTarget = await this.planning.planner.plan(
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
