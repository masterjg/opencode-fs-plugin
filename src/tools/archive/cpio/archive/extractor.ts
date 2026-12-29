import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';

import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type {
  MemberExtracting as ArchiveMemberExtracting,
} from '../../../../core/archive/members/member-extracting.js';
import type { Entry as CpioEntry } from '../entry.js';
import type { Run as ExtractionRun } from '@/core/archive/extraction/run.js';
import { FileSystemArchiveMaterializer } from '@/core/archive/extraction/file-system-archive-materializer.js';
import {
  ArchiveEntryKindResolver as ModeArchiveEntryKindResolver,
} from '@/core/archive/mode/archive-entry-kind-resolver.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import {
  ArchiveExtractionPipeline as SafeArchiveExtractionPipeline,
} from '@/core/archive/safe/archive-extraction-pipeline.js';

const SYMLINK: ArchiveEntryKind = 'symlink';

/** Extracts cpio entries through planning, permission checks, and materialization. */
export class Extractor implements ArchiveMemberExtracting {
  private readonly kinds: ModeArchiveEntryKindResolver = new ModeArchiveEntryKindResolver();

  private readonly materializer: FileSystemArchiveMaterializer = new FileSystemArchiveMaterializer();

  private readonly planning: SafeArchiveExtractionPipeline = new SafeArchiveExtractionPipeline();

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
