import type * as tar from 'tar-stream';
import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';
import type { Buf } from '@/core/readonly/buf.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import {
  ArchiveExtractionPipeline as SafeArchiveExtractionPipeline,
} from '@/core/archive/safe/archive-extraction-pipeline.js';
import {
  ArchiveMemberPathResolver as SafeArchiveMemberPathResolver,
} from '@/core/archive/safe/archive-member-path-resolver.js';
import { EntryIterator as TarEntryIterator } from '@/tools/archive/tar/entry-iterator.js';
import type { Input as TarInput } from '@/tools/archive/tar/input.js';
import type { PlannedEntry as TarPlannedEntry } from '@/tools/archive/tar/planned-entry.js';

const DIRECTORY = 'directory';

const SYMLINK = 'symlink';

/**
 * Collects planned tar archive entries with safe names and resolved targets.
 */
export class EntryPlanner {
  private readonly directoryKind = DIRECTORY;

  private readonly entries: TarEntryIterator = new TarEntryIterator();

  private readonly paths: SafeArchiveMemberPathResolver = new SafeArchiveMemberPathResolver();

  private readonly planning: SafeArchiveExtractionPipeline = new SafeArchiveExtractionPipeline();

  private readonly symlinkKind = SYMLINK;

  /**
   * Handles the plan entries operation.
   *
   * @param ctx The ctx input.
   * @param destRoot The dest root input.
   * @param buffer The buffer input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async planEntries(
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

  /**
   * Handles the entry kind operation.
   *
   * @param header The header input.
   * @returns The resulting value.
   */
  private entryKind(header: Ro<tar.Header>): ArchiveEntryKind {
    if (header.type === this.directoryKind) {
      return 'directory';
    }
    if (header.type === this.symlinkKind) {
      return 'symlink';
    }
    return 'file';
  }

  /**
   * Handles the planned entry operation.
   *
   * @param ctx The ctx input.
   * @param destRoot The dest root input.
   * @param header The header input.
   * @param data The data input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private async plannedEntry(
    ctx: Ro<RunContext>,
    destRoot: string,
    header: Ro<tar.Header>,
    data: Buf,
    input: Ro<TarInput>,
  ): Promise<TarPlannedEntry | undefined> {
    const name: string | undefined = this.paths.resolve(
      header.name,
      input.stripComponents ?? CollectionSizes.empty,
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
