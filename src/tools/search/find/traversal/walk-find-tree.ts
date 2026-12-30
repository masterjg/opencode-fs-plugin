import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { TreeWalker } from '@/core/fs/traversal/tree-walker.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import type { WalkOptions } from '@/core/fs/traversal/walk-options.js';

const INCLUDE_HIDDEN = true;

/**
 * Bounded concurrent find tree walker backed by the shared tree walker.
 */
export class WalkFindTree {
  private readonly includeHidden: boolean = INCLUDE_HIDDEN;

  private readonly walker: TreeWalker;

  /**
   * Creates a find tree walker backed by the shared walker.
   *
   * @param runtime The runtime input.
   * @param errors The errors input.
   */
  public constructor(runtime: Ro<Runtime>, errors: ErrorNormalizer) {
    this.walker = new ConcurrentTreeWalker(
      runtime,
      errors,
      new EnvironmentConcurrencyResolver(runtime),
    );
  }

  /**
   * Walks all descendants below a find root.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param root The root input.
   * @returns The resulting value.
   */
  public async walk(
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    root: string,
  ): Promise<readonly WalkEntry[]> {
    return await this.walker.walkAll(root, this.options(ctx, input));
  }

  /**
   * Builds tree walker options from the find context and input.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private options(ctx: Ro<RunContext>, input: Ro<FindInput>): WalkOptions {
    return {
      concurrency: ctx.concurrency,
      followSymlinks: input.follow ?? false,
      includeHidden: this.includeHidden,
      recursive: true,
      ...typeof input.maxDepth === 'undefined' ? {} : { maxDepth: input.maxDepth },
      signal: ctx.signal,
    };
  }
}
