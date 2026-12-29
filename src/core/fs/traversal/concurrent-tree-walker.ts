import * as path from 'node:path';
import type { Dirent, Stats } from 'node:fs';
import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import type { Controller as ConcurrencyController } from '@/core/runtime/concurrency/controller.js';
import type { Resolver as ConcurrencyResolver } from '@/core/runtime/concurrency/resolver.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { Limiter } from '@/core/runtime/concurrency/limiter.js';
import { NO_VALUE } from '@/core/no-value.js';
import { OrderedWalkEntryMerger } from '@/core/fs/traversal/ordered-walk-entry-merger.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { TreeWalker } from '@/core/fs/traversal/tree-walker.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import type { WalkOptions } from '@/core/fs/traversal/walk-options.js';

interface WalkState {
  readonly controller: ConcurrencyController;
  readonly gate: Limiter;
  readonly maxDepth: number;
  readonly options: Ro<WalkOptions>;
}

/** Bounded concurrent filesystem tree walker backed by an injected runtime. */
export class ConcurrentTreeWalker extends RuntimeService implements TreeWalker {
  private readonly abortChecker: AbortSignalChecking;

  private readonly concurrency: ConcurrencyResolver;

  private readonly errors: ErrorNormalizer;

  private readonly merger: OrderedWalkEntryMerger;

  public constructor(runtime: Ro<Runtime>, errors: ErrorNormalizer, concurrency: ConcurrencyResolver) {
    super(runtime);
    this.abortChecker = new FsAbortSignalChecker();
    this.concurrency = concurrency;
    this.errors = errors;
    this.merger = new OrderedWalkEntryMerger();
  }

  public async walkAll(root: string, options: Ro<WalkOptions> = {}): Promise<readonly WalkEntry[]> {
    const limit: number = this.concurrency.resolve(options.concurrency);

    const controller: ConcurrencyController = new BoundedConcurrencyController(limit);

    const maxDepth: number = options.maxDepth
      ?? (options.recursive ?? true ? Number.POSITIVE_INFINITY : SequenceIndexes.first);

    const state: WalkState = {
      controller,
      gate: controller.createLimiter(),
      maxDepth,
      options,
    };
    return await this.walkDir(
      root,
      SequenceIndexes.first,
      state,
    );
  }

  private async readDir(current: string): Promise<Dirent[]> {
    return await this.runtime.fs.readdir(current, { withFileTypes: true });
  }

  private async readVisibleEntries(current: string, state: Ro<WalkState>): Promise<Dirent[]> {
    let entries: Dirent[];
    try {
      entries = await state.gate.run(async (): Promise<Dirent[]> => await this.readDir(current));
    } catch (error: unknown) {
      throw this.errors.from(error, 'access');
    }
    if (state.options.includeHidden ?? false) {
      return entries;
    }
    return entries.filter((dirent: Ro<Dirent>): boolean => !dirent.name.startsWith('.'));
  }

  private async resolveEntries(current: string, state: Ro<WalkState>): Promise<(WalkEntry | undefined)[]> {
    const entries: Dirent[] = await this.readVisibleEntries(current, state);
    return await state.controller.map({
      ...typeof state.options.signal === 'undefined' ? {} : { signal: state.options.signal },
      items: entries,
      mapper: async (dirent: Ro<Dirent>): Promise<WalkEntry | undefined> => await this.statEntry(
        current,
        dirent,
        state,
      ),
    });
  }

  private async statEntry(
    current: string,
    dirent: Ro<Dirent>,
    state: Ro<WalkState>,
  ): Promise<WalkEntry | undefined> {
    const full: string = path.join(current, dirent.name);
    try {
      const stats: Stats = await state.gate.run(async (): Promise<Stats> => {
        if (state.options.followSymlinks ?? false) {
          return await this.runtime.fs.stat(full);
        }
        return await this.runtime.fs.lstat(full);
      });
      return {
        name: dirent.name,
        path: full,
        stats,
      };
    } catch (error: unknown) {
      if (this.errors.isMissing(error)) {
        return NO_VALUE;
      }
      throw this.errors.from(error, 'access');
    }
  }

  private async walkDir(current: string, depth: number, state: Ro<WalkState>): Promise<WalkEntry[]> {
    this.abortChecker.check(state.options.signal);
    const resolved: (WalkEntry | undefined)[] = await this.resolveEntries(current, state);

    const subtrees: readonly (WalkEntry[] | undefined)[] = await state.controller.map({
      ...typeof state.options.signal === 'undefined' ? {} : { signal: state.options.signal },
      items: resolved,
      mapper: async (entry: Ro<WalkEntry | undefined>): Promise<WalkEntry[] | undefined> => {
        if (typeof entry === 'undefined'
          || depth + SequenceIndexes.next >= state.maxDepth
          || !entry.stats.isDirectory()) {
          return NO_VALUE;
        }
        return await this.walkDir(
          entry.path,
          depth + SequenceIndexes.next,
          state,
        );
      },
    });
    return this.merger.merge(resolved, subtrees);
  }
}
