import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { GrepInput } from './grep-input.js';
import type { GrepTarget } from './grep-target.js';
import type { GrepTargetCollector } from './grep-target-collector.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import picomatch from 'picomatch';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import type { Stats } from 'node:fs';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Per-call collaborators used while resolving grep paths. */
interface CollectionContext {
  readonly ctx: Ro<RunContext>;
  readonly input: Ro<GrepInput>;
  readonly isIncluded: (file: string) => boolean;
}

/** Resolved path metadata needed to classify a grep target. */
interface GrepPathResolution {
  readonly stats: Stats;
  readonly target: ResolvedTarget;
}

/** Resolves grep paths into files, walking directories when recursive. */
export class CollectGrepTargets implements GrepTargetCollector {
  private readonly errors: ErrorNormalizer = new ErrnoErrorNormalizer();

  private readonly zero: number = ZERO;

  /** Collects every included file target for the requested paths. */
  public async collect(
    ctx: Ro<RunContext>,
    input: Ro<GrepInput>,
    paths: readonly string[],
  ): Promise<GrepTarget[]> {
    const context: CollectionContext = {
      ctx,
      input,
      isIncluded: this.buildFilter(input),
    };
    const targets: GrepTarget[] = [];
    await ctx.tasks.eachSequential(paths, async (requested: string): Promise<void> => {
      targets.push(...await this.targetsForPath(context, requested));
    });
    return targets;
  }

  /** Builds the include/exclude glob predicate for candidate files. */
  private buildFilter(input: Ro<GrepInput>): (file: string) => boolean {
    const include: picomatch.Matcher | undefined = this.patternMatcher(input.include);
    const exclude: picomatch.Matcher | undefined = this.patternMatcher(input.exclude);
    return (file: string): boolean => {
      const included: boolean = typeof include === 'undefined' || include(file);
      const excluded: boolean = typeof exclude !== 'undefined' && exclude(file);
      return included && !excluded;
    };
  }

  /** Walks a directory and returns every included regular file. */
  private async directoryTargets(
    context: CollectionContext,
    requested: string,
    full: string,
  ): Promise<GrepTarget[]> {
    if (!(context.input.recursive ?? false)) {
      throw new FsError(`"${requested}" is a directory; recursive is required.`, 'not-file');
    }
    const walker: ConcurrentTreeWalker = new ConcurrentTreeWalker(
      context.ctx.runtime,
      this.errors,
      new EnvironmentConcurrencyResolver(context.ctx.runtime),
    );
    const entries: readonly WalkEntry[] = await walker.walkAll(full, {
      concurrency: context.ctx.concurrency,
      includeHidden: true,
      signal: context.ctx.signal,
    });
    return entries
      .filter((entry: Ro<WalkEntry>): boolean => entry.stats.isFile() && context.isIncluded(entry.path))
      .map((entry: Ro<WalkEntry>): GrepTarget => ({ full: entry.path, requested: entry.path }));
  }

  /** Compiles optional glob patterns into a basename matcher. */
  private patternMatcher(patterns: readonly string[] | undefined): picomatch.Matcher | undefined {
    if (typeof patterns === 'undefined' || patterns.length === this.zero) {
      return NO_VALUE;
    }
    return picomatch([...patterns], { basename: true, dot: true });
  }

  /** Resolves one requested path, suppressing failures under noMessages. */
  private async resolvePathTarget(
    context: CollectionContext,
    requested: string,
  ): Promise<GrepPathResolution | undefined> {
    let target: ResolvedTarget;
    try {
      target = await context.ctx.sandbox.resolveFollow(requested);
    } catch (error: unknown) {
      if (context.input.noMessages ?? false) {
        return NO_VALUE;
      }
      throw error;
    }
    const stats: Stats = await this.statTarget(
      context.ctx,
      requested,
      target.full,
    );
    return { stats, target };
  }

  /** Reads required path metadata and reports missing paths as not-found. */
  private async statTarget(ctx: Ro<RunContext>, requested: string, full: string): Promise<Stats> {
    const metadata: RuntimeFileMetadataReader = new RuntimeFileMetadataReader({
      errors: this.errors,
      runtime: ctx.runtime,
    });
    const stats: Stats | undefined = await metadata.optionalLstat(full);
    if (typeof stats === 'undefined') {
      throw new FsError(`Not found: "${requested}"`, 'not-found');
    }
    return stats;
  }

  /** Resolves and authorizes one requested path into grep targets. */
  private async targetsForPath(
    context: CollectionContext,
    requested: string,
  ): Promise<GrepTarget[]> {
    const resolved: GrepPathResolution | undefined = await this.resolvePathTarget(context, requested);
    if (typeof resolved === 'undefined') {
      return [];
    }
    const isDirectory: boolean = resolved.stats.isDirectory();
    const kind: 'directory' | 'file' = isDirectory ? 'directory' : 'file';
    const boundary: string = context.ctx.sandbox.boundaryFor(resolved.target.full, kind);
    await context.ctx.permission.assert([{ boundary, target: resolved.target }]);
    if (isDirectory) {
      return await this.directoryTargets(
        context,
        requested,
        resolved.target.full,
      );
    }
    if (context.isIncluded(resolved.target.full)) {
      return [{ full: resolved.target.full, requested }];
    }
    return [];
  }
}
