import type { CopyDirectoryRequest } from './copy-directory-request.js';
import type { CopyLimiter } from './copy-limiter.js';
import type { CopyOptions } from './copy-options.js';
import type { FileJob } from './file-job.js';
import type { LinkJob } from './link-job.js';
import type { RecursiveTreeCopierDependencies } from './recursive-tree-copier-dependencies.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SkipRequest } from './skip-request.js';
import type { Stats } from 'node:fs';
import type { TreeCopier } from './tree-copier.js';
import { ZERO } from '../../support/numbers/zero.js';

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
      return ZERO;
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
