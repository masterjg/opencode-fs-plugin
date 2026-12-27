import type { ArchiveEntryKind } from '@/tools/shared/archive/archive-entry-kind.js';
import type { ArchiveEntryMaterializing } from '@/tools/shared/archive/archive-entry-materializing.js';
import { ArchiveExtractionRootResolver } from '@/tools/shared/archive/extraction-root.js';
import type { ArchiveKindResolver } from '@/tools/shared/archive/archive-kind-resolver.js';
import type { ArchiveTargetPlanning } from '@/tools/shared/archive/archive-target-planning.js';
import type { CpioArchiveExtracting } from './cpio-archive-extracting.js';
import type { CpioEntry } from './cpio-entry.js';
import type { CpioMember } from './cpio-member.js';
import type { ExtractionRootResolving } from '@/tools/shared/archive/extraction-root-resolving.js';
import { FileSystemArchiveMaterializer } from '@/tools/shared/archive/materialize-archive-entry.js';
import type { MemberNameNormalizing } from '@/tools/shared/archive/member-name-normalizing.js';
import { ModeArchiveKindResolver } from '@/tools/shared/archive/archive-kind-from-mode.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { PlannedExtractionRunner } from '@/tools/shared/archive/run-archive-extraction.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveMemberNameNormalizer } from '@/tools/shared/archive/safe-member-name.js';
import { SafeArchiveTargetPlanner } from '@/tools/shared/archive/plan-archive-target.js';

const SYMLINK: ArchiveEntryKind = 'symlink';

/** Extracts cpio entries through planning, permission checks, and materialization. */
export class CpioArchiveExtractor implements CpioArchiveExtracting {
  private readonly kinds: Ro<ArchiveKindResolver> = new ModeArchiveKindResolver();

  private readonly materializer: Ro<ArchiveEntryMaterializing> = new FileSystemArchiveMaterializer();

  private readonly names: Ro<MemberNameNormalizing> = new SafeArchiveMemberNameNormalizer();

  private readonly planner: Ro<ArchiveTargetPlanning> = new SafeArchiveTargetPlanner();

  private readonly roots: Ro<ExtractionRootResolving> = new ArchiveExtractionRootResolver();

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  public async extract(
    ctx: Ro<RunContext>,
    selected: Ro<readonly CpioMember[]>,
    directory?: string,
  ): Promise<void> {
    const root: ResolvedTarget = await this.roots.resolve(ctx, directory);
    const extraction: PlannedExtractionRunner = new PlannedExtractionRunner();
    await extraction.run(ctx, {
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
    });
  }

  private async planEntry(
    ctx: Ro<RunContext>,
    root: Ro<ResolvedTarget>,
    entry: Ro<CpioMember>,
  ): Promise<CpioEntry> {
    const name: string = this.names.normalize(entry.name);
    const kind: ArchiveEntryKind = this.kinds.resolve(entry.mode);
    const target: ResolvedTarget = await this.planner.plan(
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
