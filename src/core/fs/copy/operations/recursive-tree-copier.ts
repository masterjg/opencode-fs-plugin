import type { SignalChecking as AbortSignalChecking } from '../../../runtime/abort/signal-checking.js';
import type { BoundedDirectoryCopier } from './bounded-directory-copier.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { DirectoryRequest as CopyDirectoryRequest } from './directory-request.js';
import type { Limiter as CopyLimiter } from '../policy/limiter.js';
import type { Options as CopyOptions } from '../policy/options.js';
import type { FileJob } from '../entries/file-job.js';
import type { GuardedFileCopier } from '../entries/guarded-file-copier.js';
import type { LinkJob } from '../entries/link-job.js';
import type { Ro } from '../../../support/readonly/ro.js';
import type { RuntimeSourceStatsReader } from '../entries/runtime-source-stats-reader.js';
import type { SafeCopyPolicy } from '../policy/safe-copy-policy.js';
import type { SkipRequest } from '../policy/skip-request.js';
import type { Stats } from 'node:fs';
import type { SymlinkTargetCopier } from './symlink-target-copier.js';
import type { TreeCopier } from './tree-copier.js';

interface TreeEntryRequest extends SkipRequest {
  readonly src: string;
}

/** Recursively copies filesystem entries according to copy options and guards. */
export class RecursiveTreeCopier implements TreeCopier {
  private readonly dependencies: Ro<RecursiveTreeCopierDependencies>;

  public constructor(dependencies: Ro<RecursiveTreeCopierDependencies>) {
    this.dependencies = dependencies;
  }

  public async copyTree(
    source: string,
    destination: string,
    options: Ro<CopyOptions>,
  ): Promise<number> {
    this.dependencies.abortChecker.check(options.signal);
    const limit: Ro<CopyLimiter> = options.limiter ?? this.dependencies.immediateLimiter;
    const stats: Stats = await this.dependencies.sourceStats.read(
      source,
      options,
      limit,
    );
    return await this.copyEntry({
      dest: destination,
      limit,
      options,
      src: source,
      stats,
    });
  }

  private async copyEntry(request: Ro<TreeEntryRequest>): Promise<number> {
    if (await this.dependencies.policy.shouldSkipExisting(request)) {
      return CollectionSizes.empty;
    }
    if (this.dependencies.policy.isLinkCopy(request.stats, request.options)) {
      const linkJob: Ro<LinkJob> = request;
      return await this.dependencies.linkCopier.copyLink(linkJob);
    }
    if (request.stats.isDirectory()) {
      const directoryRequest: Ro<CopyDirectoryRequest> = {
        copier: this,
        dest: request.dest,
        limit: request.limit,
        options: request.options,
        src: request.src,
        stats: request.stats,
      };
      return await this.dependencies.directoryCopier.copyDirectory(directoryRequest);
    }
    const fileJob: Ro<FileJob> = request;
    return await this.dependencies.fileCopier.copyFile(fileJob);
  }
}

/** Collaborators required by the recursive tree copier. */
interface RecursiveTreeCopierDependencies {
  readonly abortChecker: Ro<AbortSignalChecking>;
  readonly directoryCopier: Ro<BoundedDirectoryCopier>;
  readonly fileCopier: Ro<GuardedFileCopier>;
  readonly immediateLimiter: Ro<CopyLimiter>;
  readonly linkCopier: Ro<SymlinkTargetCopier>;
  readonly policy: Ro<SafeCopyPolicy>;
  readonly sourceStats: Ro<RuntimeSourceStatsReader>;
}
