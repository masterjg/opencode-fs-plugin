import * as path from 'node:path';
import type { ArchiveMemberWalking } from './archive-member-walking.js';
import type { ArchivePathSeparatorNormalizing } from './archive-path-separator-normalizing.js';
import type { ArchiveWalkOptions } from './archive-walk-options.js';
import { ConcurrentTreeWalker } from '@/core/fs/traversal/concurrent-tree-walker.js';
import { EnvironmentConcurrencyResolver } from '@/core/runtime/concurrency/environment-concurrency-resolver.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SlashPathSeparatorNormalizer } from './slash-path-separator-normalizer.js';
import type { SourceMember } from './source-member.js';
import type { TreeWalker } from '@/core/fs/traversal/tree-walker.js';
import type { WalkEntry } from '@/core/fs/traversal/walk-entry.js';
import type { WalkOptions } from '@/core/fs/traversal/walk-options.js';

/** Walks directory trees into archive member entries with bounded concurrency. */
export class ConcurrentArchiveMemberWalker implements ArchiveMemberWalking {
  private readonly namer: Ro<ArchivePathSeparatorNormalizing> = new SlashPathSeparatorNormalizer();

  private readonly walker: Ro<TreeWalker>;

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
