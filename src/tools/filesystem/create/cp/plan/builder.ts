import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Destination as CpDestination } from '@/tools/filesystem/create/cp/destination.js';
import type { Entry as CpEntry } from '@/tools/filesystem/create/cp/entry.js';
import type { Flags as CpFlags } from '@/tools/filesystem/create/cp/flags.js';
import type { Input as CpInput } from '@/tools/filesystem/create/cp/input.js';
import type { Plan as CpPlan } from '@/tools/filesystem/create/cp/plan/plan.js';
import type { Source as CpSource } from '@/tools/filesystem/create/cp/source.js';
import type { MetadataCopyPlanValidator } from '@/core/fs/copy/entries/metadata-copy-plan-validator.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const DEFAULT_DEREFERENCE: boolean = true;

const DISABLED: boolean = false;

/**
 * Metadata-backed cp destination and copy job planner.
 */
export class Builder {
  private readonly archiveFlags: CpFlags = {
    dereference: false,
    preserve: true,
    recursive: true,
  };

  private readonly disabled: boolean = DISABLED;

  private readonly support: MetadataCopyPlanValidator;

  /**
   * Creates the builder instance.
   *
   * @param support The support input.
   */
  public constructor(support: MetadataCopyPlanValidator) {
    this.support = support;
  }

  /**
   * Handles the destination candidate operation.
   *
   * @param destination The destination input.
   * @param source The source input.
   * @returns The resulting value.
   */
  private static destinationCandidate(destination: Ro<CpDestination>, source: Ro<CpSource>): string {
    if (destination.directory || destination.multiple) {
      return path.join(destination.full, path.basename(path.resolve(source.requested)));
    }
    if (destination.noClobber || source.isSymlink) {
      return destination.unfollowed;
    }
    return destination.full;
  }

  /**
   * Handles the plan job operation.
   *
   * @param ctx The ctx input.
   * @param destination The destination input.
   * @param source The source input.
   * @returns The resulting value.
   */
  private static async planJob(
    ctx: Ro<RunContext>,
    destination: Ro<CpDestination>,
    source: Ro<CpSource>,
  ): Promise<CpEntry> {
    const candidate: string = Builder.destinationCandidate(destination, source);
    const unfollowed: boolean = destination.noClobber || source.isSymlink;
    const target: ResolvedTarget = unfollowed
      ? await ctx.sandbox.resolveForCreate(candidate)
      : await ctx.sandbox.resolveForWrite(candidate);
    return {
      destination: target,
      source,
    };
  }

  /**
   * Builds the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param sources The sources input.
   * @returns The resulting value.
   */
  public async build(
    ctx: Ro<RunContext>,
    input: Ro<CpInput>,
    sources: readonly CpSource[],
  ): Promise<CpPlan> {
    const unfollowedTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.destination);
    const destinationTarget: ResolvedTarget = await ctx.sandbox.resolveForWrite(input.destination);
    const directory: boolean = await this.support.destinationDirectory(destinationTarget.full, sources.length);
    const destination: CpDestination = {
      directory,
      full: destinationTarget.full,
      multiple: sources.length > CollectionSizes.single,
      noClobber: input.noClobber ?? false,
      unfollowed: unfollowedTarget.full,
    };
    const jobs: CpEntry[] = await ctx.tasks.map({
      items: sources,

      /**
       * Handles the mapper operation.
       *
       * @param source The source input.
       * @returns The resulting value.
       */
      mapper: async (source: Ro<CpSource>): Promise<CpEntry> => await Builder.planJob(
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

  /**
   * Handles the flags operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public flags(input: Ro<CpInput>): CpFlags {
    if (input.archive ?? false) {
      return this.archiveFlags;
    }
    return {
      dereference: input.dereference ?? DEFAULT_DEREFERENCE,
      preserve: input.preserve ?? this.disabled,
      recursive: input.recursive ?? this.disabled,
    };
  }
}
