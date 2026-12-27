import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { FindInput } from './find-input.js';
import type { FindTreeWalker } from './find-tree-walker.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { TreeWalker } from '@/core/fs/traversal/tree-walker.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import type { WalkOptions } from '@/core/fs/traversal/walk-options.js';

const INCLUDE_HIDDEN = true;

/** Bounded concurrent find tree walker backed by the shared tree walker. */
export class WalkFindTree implements FindTreeWalker {
  private readonly includeHidden: boolean = INCLUDE_HIDDEN;

  private readonly walker: TreeWalker;

  /** Creates a find tree walker backed by the shared walker. */
  public constructor(runtime: Ro<Runtime>, errors: ErrorNormalizer) {
    this.walker = new ConcurrentTreeWalker(
      runtime,
      errors,
      new EnvironmentConcurrencyResolver(runtime),
    );
  }

  /** Walks all descendants below a find root. */
  public async walk(
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    root: string,
  ): Promise<readonly WalkEntry[]> {
    return await this.walker.walkAll(root, this.options(ctx, input));
  }

  /** Builds tree walker options from the find context and input. */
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
