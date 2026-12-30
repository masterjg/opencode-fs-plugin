import * as path from 'node:path';
import type { WalkOptions as ArchiveWalkOptions } from '@/core/archive/members/walk-options.js';
import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SlashPathSeparatorNormalizer } from '@/core/archive/members/slash-path-separator-normalizer.js';
import type { SourceMember } from '@/core/archive/members/source-member.js';
import type { TreeWalker } from '@/core/fs/traversal/tree-walker.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import type { WalkOptions } from '@/core/fs/traversal/walk-options.js';

/**
 * Walks directory trees into archive member entries with bounded concurrency.
 */
export class ConcurrentArchiveMemberWalker {
  private readonly namer: SlashPathSeparatorNormalizer = new SlashPathSeparatorNormalizer();

  private readonly walker: Ro<TreeWalker>;

  /**
   * Creates the concurrent archive member walker instance.
   *
   * @param runtime The runtime input.
   * @param errors The errors input.
   */
  public constructor(
    runtime: Ro<Runtime>,
    errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer(),
  ) {
    const concurrency = new EnvironmentConcurrencyResolver(runtime);
    this.walker = new ConcurrentTreeWalker(
      runtime,
      errors,
      concurrency,
    );
  }

  /**
   * Handles the walk operation.
   *
   * @param full The full input.
   * @param name The name input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async walk(
    full: string,
    name: string,
    options: Ro<ArchiveWalkOptions>,
  ): Promise<SourceMember[]> {
    const walkOptions: Ro<WalkOptions> = {
      concurrency: options.concurrency,
      includeHidden: true,
      recursive: true,
      signal: options.signal,
    };
    const walked: readonly WalkEntry[] = await this.walker.walkAll(full, walkOptions);
    return walked.flatMap((entry: Ro<WalkEntry>): SourceMember[] => {
      const member: string = `${name}/${this.namer.name(path.relative(full, entry.path))}`;
      if (!(options.include?.(entry, member) ?? true)) {
        return [];
      }
      return [{
        full: entry.path,
        name: member,
        stats: entry.stats,
      }];
    });
  }
}
