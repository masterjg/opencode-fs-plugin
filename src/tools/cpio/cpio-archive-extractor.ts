import type { ArchiveEntryKind } from '@/core/archive/archive-entry-kind.js';
import type { ArchiveEntryKindResolving } from '@/core/archive/archive-entry-kind-resolving.js';
import type { ArchiveEntryMaterializing } from '@/core/archive/archive-entry-materializing.js';
import type { ArchiveExtractionPipeline } from '@/core/archive/archive-extraction-pipeline.js';
import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { ArchiveMemberExtracting } from '../../core/archive/archive-member-extracting.js';
import type { CpioEntry } from './cpio-entry.js';
import type { ExtractionRun } from '@/core/archive/extraction-run.js';
import { FileSystemArchiveMaterializer } from '@/core/archive/file-system-archive-materializer.js';
import { ModeArchiveEntryKindResolver } from '@/core/archive/mode-archive-entry-kind-resolver.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveExtractionPipeline } from '@/core/archive/safe-archive-extraction-pipeline.js';

const SYMLINK: ArchiveEntryKind = 'symlink';

/** Extracts cpio entries through planning, permission checks, and materialization. */
export class CpioArchiveExtractor implements ArchiveMemberExtracting {
  private readonly kinds: Ro<ArchiveEntryKindResolving> = new ModeArchiveEntryKindResolver();

  private readonly materializer: Ro<ArchiveEntryMaterializing> = new FileSystemArchiveMaterializer();

  private readonly planning: Ro<ArchiveExtractionPipeline> = new SafeArchiveExtractionPipeline();

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  public readonly extract: ArchiveMemberExtracting['extract'] = async (
    ctx,
    selected,
    directory,
  ): Promise<void> => {
    await this.planning.extract(ctx, {
      directory,
      run: (root: ResolvedTarget): ExtractionRun<ArchiveMember, CpioEntry> => ({
        modeOf: (item: Ro<CpioEntry>): number => item.entry.mode,
        nameOf: (item: Ro<CpioEntry>): string => item.name,
        plan: async (entry: Ro<ArchiveMember>): Promise<CpioEntry> => await this.planEntry(
          ctx,
          root,
          entry,
        ),
        root,
        sources: selected,
        write: async (item: Ro<CpioEntry>): Promise<void> => await this.writeEntry(ctx, item),
      }),
    });
  };

  private async planEntry(
    ctx: Ro<RunContext>,
    root: Ro<ResolvedTarget>,
    entry: Ro<ArchiveMember>,
  ): Promise<CpioEntry> {
    const name: string = this.planning.names.normalize(entry.name);
    const kind: ArchiveEntryKind = this.kinds.resolve(entry.mode);
    const target: ResolvedTarget = await this.planning.planner.plan(
      ctx,
      root.full,
      name,
      kind,
      entry.data.toString('utf8'),
    );
    return {
      entry,
      kind,
      name,
      target,
    };
  }

  private async writeEntry(ctx: Ro<RunContext>, item: Ro<CpioEntry>): Promise<void> {
    await this.materializer.materialize(ctx, {
      data: item.entry.data,
      kind: item.kind,
      linkname: item.kind === this.symlinkKind ? item.entry.data.toString('utf8') : NO_VALUE,
      mode: item.entry.mode,
      target: item.target,
    });
  }
}
