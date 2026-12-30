import type { Input as ChmodInput } from '@/tools/filesystem/modify/chmod/input.js';
import type { Target as ChmodTarget } from '@/tools/filesystem/modify/chmod/target.js';
import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { NO_VALUE } from '@/core/no-value.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Stats } from 'node:fs';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/**
 * Runtime-backed chmod target walker and reference mode reader.
 */
export class ModeResolver extends RuntimeService {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly numbers: NumericStatConverter;

  private readonly walker: Ro<ConcurrentTreeWalker>;

  /**
   * Creates a resolver backed by the supplied runtime.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    this.numbers = new NumericStatConverter();
    this.walker = new ConcurrentTreeWalker(
      runtime,
      errors,
      new EnvironmentConcurrencyResolver(runtime),
    );
  }

  /**
   * Handles the reference mode operation.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async referenceMode(ctx: Ro<RunContext>, input: Ro<ChmodInput>): Promise<number | undefined> {
    if (typeof input.reference === 'undefined') {
      return NO_VALUE;
    }
    const metadata = new RuntimeFileMetadataReader({
      errors: new ErrnoErrorNormalizer(),
      runtime: this.runtime,
    });
    const stats: Stats = await metadata.referenceStats(
      ctx.sandbox,
      ctx.permission,
      input.reference,
    );
    return this.bitwise.and(this.numbers.toNumber(stats.mode), FileModeMasks.fullPermissions);
  }

  /**
   * Handles the targets operation.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async targets(
    ctx: Ro<RunContext>,
    requested: string,
    input: Ro<ChmodInput>,
  ): Promise<ChmodTarget[]> {
    const root = input.noDereference ?? false
      ? await ctx.sandbox.resolveForCreate(requested)
      : await ctx.sandbox.resolveFollow(requested);
    ctx.sandbox.assertSafeToDelete(root.full);
    const rootStats: Stats = await ctx.sandbox.lstat(root.full, requested);
    const targets: ChmodTarget[] = [{ directory: rootStats.isDirectory(), target: root }];
    if (!(input.recursive ?? false) || !rootStats.isDirectory()) {
      return targets;
    }
    targets.push(...await this.walkTargets(
      ctx,
      root,
      input,
    ));
    return targets;
  }

  /**
   * Handles the walk targets operation.
   *
   * @param ctx The ctx input.
   * @param root The root input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private async walkTargets(
    ctx: Ro<RunContext>,
    root: Ro<ResolvedTarget>,
    input: Ro<ChmodInput>,
  ): Promise<ChmodTarget[]> {
    const entries: readonly WalkEntry[] = await this.walker.walkAll(root.full, {
      concurrency: ctx.concurrency,
      recursive: true,
      signal: ctx.signal,
    });
    const filtered: readonly WalkEntry[] = entries.filter(
      (entry: Ro<WalkEntry>): boolean => (input.noDereference ?? false) || !entry.stats.isSymbolicLink(),
    );
    return filtered.map((entry: Ro<WalkEntry>): ChmodTarget => ({
      directory: entry.stats.isDirectory(),
      target: {
        full: entry.path,
        outside: root.outside,
        realAncestor: root.realAncestor,
        requested: entry.path,
      },
    }));
  }
}
