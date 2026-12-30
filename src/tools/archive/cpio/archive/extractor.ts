import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';
import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import type {
  MemberExtracting as ArchiveMemberExtracting,
} from '@/core/archive/members/member-extracting.js';
import type { Entry as CpioEntry } from '@/tools/archive/cpio/entry.js';
import type { Run as ExtractionRun } from '@/core/archive/extraction/run.js';
import { FileSystemArchiveMaterializer } from '@/core/archive/extraction/file-system-archive-materializer.js';
import {
  ArchiveEntryKindResolver as ModeArchiveEntryKindResolver,
} from '@/core/archive/mode/archive-entry-kind-resolver.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import {
  ArchiveExtractionPipeline as SafeArchiveExtractionPipeline,
} from '@/core/archive/safe/archive-extraction-pipeline.js';

const SYMLINK: ArchiveEntryKind = 'symlink';

/**
 * Extracts cpio entries through planning, permission checks, and materialization.
 */
export class Extractor implements ArchiveMemberExtracting {
  private readonly kinds: ModeArchiveEntryKindResolver = new ModeArchiveEntryKindResolver();

  private readonly materializer: FileSystemArchiveMaterializer = new FileSystemArchiveMaterializer();

  private readonly planning: SafeArchiveExtractionPipeline = new SafeArchiveExtractionPipeline();

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  /**
   * Handles the extract operation.
   *
   * @param ctx The ctx input.
   * @param selected The selected input.
   * @param directory The directory input.
   */
  public readonly extract: ArchiveMemberExtracting['extract'] = async (
    ctx,
    selected,
    directory,
  ): Promise<void> => {
    await this.planning.extract(ctx, {
      directory,

      /**
       * Runs the configured value.
       *
       * @param root The root input.
       * @returns The resulting value.
       */
      run: (root: ResolvedTarget): ExtractionRun<ArchiveMember, CpioEntry> => ({
        /**
         * Handles the mode of operation.
         *
         * @param item The item input.
         * @returns The resulting value.
         */
        modeOf: (item: Ro<CpioEntry>): number => item.entry.mode,

        /**
         * Handles the name of operation.
         *
         * @param item The item input.
         * @returns The resulting value.
         */
        nameOf: (item: Ro<CpioEntry>): string => item.name,

        /**
         * Handles the plan operation.
         *
         * @param entry The entry input.
         * @returns The resulting value.
         */
        plan: async (entry: Ro<ArchiveMember>): Promise<CpioEntry> => await this.planEntry(
          ctx,
          root,
          entry,
        ),
        root,
        sources: selected,

        /**
         * Writes the configured value.
         *
         * @param item The item input.
         */
        write: async (item: Ro<CpioEntry>): Promise<void> => await this.writeEntry(ctx, item),
      }),
    });
  };

  /**
   * Handles the plan entry operation.
   *
   * @param ctx The ctx input.
   * @param root The root input.
   * @param entry The entry input.
   * @returns The resulting value.
   */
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

  /**
   * Writes the entry.
   *
   * @param ctx The ctx input.
   * @param item The item input.
   */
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
