import * as path from 'node:path';
import type { CpDestination } from './cp-destination.js';
import type { CpEntry } from './cp-entry.js';
import type { CpFlags } from './cp-flags.js';
import type { CpInput } from './cp-input.js';
import type { CpPlan } from './cp-plan.js';
import type { CpPlanner } from './cp-planner.js';
import type { CpSource } from './cp-path.js';
import type { FileMetadataReader } from '@/core/fs/paths/file-metadata-reader.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const DISABLED: boolean = false;

/** Metadata-backed cp destination and copy job planner. */
export class CpPlanBuilder implements CpPlanner {
  private readonly archiveFlags: CpFlags = {
    dereference: false,
    preserve: true,
    recursive: true,
  };

  private readonly disabled: boolean = DISABLED;

  private readonly metadata: Ro<FileMetadataReader>;

  public constructor(metadata: Ro<FileMetadataReader>) {
    this.metadata = metadata;
  }

  private static destinationCandidate(destination: Ro<CpDestination>, source: Ro<CpSource>): string {
    if (destination.directory || destination.multiple) {
      return path.join(destination.full, path.basename(path.resolve(source.requested)));
    }
    if (destination.noClobber || source.isSymlink) {
      return destination.unfollowed;
    }
    return destination.full;
  }

  private static async planJob(
    ctx: Ro<RunContext>,
    destination: Ro<CpDestination>,
    source: Ro<CpSource>,
  ): Promise<CpEntry> {
    const candidate: string = CpPlanBuilder.destinationCandidate(destination, source);
    const unfollowed: boolean = destination.noClobber || source.isSymlink;
    const target: ResolvedTarget = unfollowed
      ? await ctx.sandbox.resolveForCreate(candidate)
      : await ctx.sandbox.resolveForWrite(candidate);
    return {
      destination: target,
      source,
    };
  }

  public async build(
    ctx: Ro<RunContext>,
    input: Ro<CpInput>,
    sources: readonly CpSource[],
  ): Promise<CpPlan> {
    const unfollowedTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.destination);
    const destinationTarget: ResolvedTarget = await ctx.sandbox.resolveForWrite(input.destination);
    const directory: boolean = await this.destinationDirectory(destinationTarget.full, sources.length);
    const destination: CpDestination = {
      directory,
      full: destinationTarget.full,
      multiple: sources.length > ONE,
      noClobber: input.noClobber ?? false,
      unfollowed: unfollowedTarget.full,
    };
    const jobs: CpEntry[] = await ctx.tasks.map({
      items: sources,
      mapper: async (source: Ro<CpSource>): Promise<CpEntry> => await CpPlanBuilder.planJob(
        ctx,
        destination,
        source,
      ),
      signal: ctx.signal,
    });
    return {
      destination,
      jobs,
      sources,
    };
  }

  public flags(input: Ro<CpInput>): CpFlags {
    if (input.archive ?? false) {
      return this.archiveFlags;
    }
    return {
      dereference: input.dereference ?? this.disabled,
      preserve: input.preserve ?? this.disabled,
      recursive: input.recursive ?? this.disabled,
    };
  }

  private async destinationDirectory(full: string, sourceCount: number): Promise<boolean> {
    const stats = await this.metadata.optionalLstat(full);
    const directory: boolean = stats?.isDirectory() ?? false;
    if (sourceCount > ONE && !directory) {
      throw new FsError('Multiple sources require an existing directory destination.', 'not-directory');
    }
    return directory;
  }
}
