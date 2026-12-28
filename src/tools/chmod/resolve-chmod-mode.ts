import type { ChmodInput } from './chmod-input.js';
import type { ChmodResolver } from './chmod-resolver.js';
import type { ChmodTarget } from './chmod-target.js';
import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import { OCTAL_7777 } from '@/core/support/numbers/octal-7777.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import type { Stats } from 'node:fs';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';

/** Runtime-backed chmod target walker and reference mode reader. */
export class ChmodModeResolver extends RuntimeService implements ChmodResolver {
  private readonly bitwise: Ro<IntegerBitwiseOperations> = new IntegerBitwiseOperations();

  private readonly numbers: Ro<NumericStatConverter>;

  private readonly walker: Ro<ConcurrentTreeWalker>;

  /** Creates a resolver backed by the supplied runtime. */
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
    return this.bitwise.and(this.numbers.toNumber(stats.mode), OCTAL_7777);
  }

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
