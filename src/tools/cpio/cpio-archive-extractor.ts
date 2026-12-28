import type { ArchiveEntryKind } from '@/tools/shared/archive/archive-entry-kind.js';
import type { ArchiveEntryMaterializing } from '@/tools/shared/archive/archive-entry-materializing.js';
import { ArchiveExtractionPlanner } from '@/tools/shared/archive/archive-extraction-planner.js';
import type { ArchiveExtractionPlanning } from '@/tools/shared/archive/archive-extraction-planning.js';
import type { ArchiveKindResolver } from '@/tools/shared/archive/archive-kind-resolver.js';
import type { CpioArchiveExtracting } from './cpio-archive-extracting.js';
import type { CpioEntry } from './cpio-entry.js';
import type { CpioMember } from './cpio-member.js';
import type { ExtractionRun } from '@/tools/shared/archive/extraction-run.js';
import { FileSystemArchiveMaterializer } from '@/tools/shared/archive/file-system-archive-materializer.js';
import { ModeArchiveKindResolver } from '@/tools/shared/archive/mode-archive-kind-resolver.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const SYMLINK: ArchiveEntryKind = 'symlink';

/** Extracts cpio entries through planning, permission checks, and materialization. */
export class CpioArchiveExtractor implements CpioArchiveExtracting {
  private readonly kinds: Ro<ArchiveKindResolver> = new ModeArchiveKindResolver();

  private readonly materializer: Ro<ArchiveEntryMaterializing> = new FileSystemArchiveMaterializer();

  private readonly planning: Ro<ArchiveExtractionPlanning> = new ArchiveExtractionPlanner();

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  public readonly extract: CpioArchiveExtracting['extract'] = async (
    ctx,
    selected,
    directory,
  ): Promise<void> => {
    await this.planning.extract(ctx, {
      directory,
      run: (root: ResolvedTarget): ExtractionRun<CpioMember, CpioEntry> => ({
        modeOf: (item: Ro<CpioEntry>): number => item.entry.mode,
        nameOf: (item: Ro<CpioEntry>): string => item.name,
        plan: async (entry: Ro<CpioMember>): Promise<CpioEntry> => await this.planEntry(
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
    entry: Ro<CpioMember>,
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
