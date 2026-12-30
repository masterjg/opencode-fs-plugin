import type { Buf } from '@/core/readonly/buf.js';
import { EntryPlanner } from '@/tools/archive/tar/archive/entry-planner.js';
import { FileSystemArchiveMaterializer } from '@/core/archive/extraction/file-system-archive-materializer.js';
import { NormalizingArchiveDirectoryMaker } from '@/core/archive/extraction/normalizing-archive-directory-maker.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import {
  ArchiveExtractionPipeline as SafeArchiveExtractionPipeline,
} from '@/core/archive/safe/archive-extraction-pipeline.js';
import type { Input as TarInput } from '@/tools/archive/tar/input.js';
import type { PlannedEntry as TarPlannedEntry } from '@/tools/archive/tar/planned-entry.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { WorkspaceArchiveResultBuilder } from '@/core/archive/shared/workspace-archive-result-builder.js';

/**
 * Extracts tar archives through planning, permission checks, and materialization.
 */
export class Extractor {
  private readonly directories: NormalizingArchiveDirectoryMaker = new NormalizingArchiveDirectoryMaker();

  private readonly materializer: FileSystemArchiveMaterializer = new FileSystemArchiveMaterializer();

  private readonly planner: EntryPlanner = new EntryPlanner();

  private readonly planning: SafeArchiveExtractionPipeline = new SafeArchiveExtractionPipeline();

  private readonly results: WorkspaceArchiveResultBuilder = new WorkspaceArchiveResultBuilder();

  /**
   * Handles the extract operation.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param buffer The buffer input.
   * @returns The resulting value.
   */
  public async extract(
    ctx: Ro<RunContext>,
    input: Ro<TarInput>,
    buffer: Buf,
  ): Promise<ToolResult> {
    const destTarget: ResolvedTarget = await this.planning.roots.resolve(ctx, input.directory);
    const planned: TarPlannedEntry[] = await this.planner.planEntries(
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

  /**
   * Ensures the directory.
   *
   * @param ctx The ctx input.
   * @param destRoot The dest root input.
   */
  private async ensureDirectory(ctx: Ro<RunContext>, destRoot: string): Promise<void> {
    try {
      await ctx.sandbox.lstat(destRoot);
    } catch {
      await this.directories.make(ctx, destRoot);
    }
  }

  /**
   * Handles the extract planned operation.
   *
   * @param ctx The ctx input.
   * @param destTarget The dest target input.
   * @param planned The planned input.
   * @returns The resulting value.
   */
  private async extractPlanned(
    ctx: Ro<RunContext>,
    destTarget: Ro<ResolvedTarget>,
    planned: Ro<readonly TarPlannedEntry[]>,
  ): Promise<string[]> {
    return await this.planning.extraction.run(ctx, {
      /**
       * Handles the mode of operation.
       *
       * @param item The item input.
       * @returns The resulting value.
       */
      modeOf: (item: Ro<TarPlannedEntry>): number => item.header.mode,

      /**
       * Handles the name of operation.
       *
       * @param item The item input.
       * @returns The resulting value.
       */
      nameOf: (item: Ro<TarPlannedEntry>): string => item.name,

      /**
       * Handles the plan operation.
       *
       * @param item The item input.
       * @returns The resulting value.
       */
      plan: async (item: Ro<TarPlannedEntry>): Promise<TarPlannedEntry> => await Promise.resolve(item),

      /**
       * Prepares the configured value.
       */
      prepare: async (): Promise<void> => await this.ensureDirectory(ctx, destTarget.full),
      root: destTarget,
      sources: planned,

      /**
       * Writes the configured value.
       *
       * @param item The item input.
       */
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
}
