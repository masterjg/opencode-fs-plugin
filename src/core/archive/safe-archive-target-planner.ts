import * as path from 'node:path';
import type { AbortSignalChecking } from '@/core/runtime/abort/abort-signal-checking.js';
import type { ArchiveEntryKind } from './archive-entry-kind.js';
import type { ArchiveTargetPlanning } from './archive-target-planning.js';
import type { ArchiveTargetResolving } from './archive-target-resolving.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { LinkTargetChecking } from './link-target-checking.js';
import { RelativeLinkTargetChecker } from './relative-link-target-checker.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxArchiveTargetResolver } from './sandbox-archive-target-resolver.js';

const SYMLINK = 'symlink';

/** Plans extraction targets after abort, symlink-target, and sandbox checks. */
export class SafeArchiveTargetPlanner implements ArchiveTargetPlanning {
  private readonly abort: Ro<AbortSignalChecking>;

  private readonly links: Ro<LinkTargetChecking>;

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  private readonly targets: Ro<ArchiveTargetResolving>;

  public constructor(
    abort: Ro<AbortSignalChecking> = new FsAbortSignalChecker(),
    links: Ro<LinkTargetChecking> = new RelativeLinkTargetChecker(),
    targets: Ro<ArchiveTargetResolving> = new SandboxArchiveTargetResolver(),
  ) {
    this.abort = abort;
    this.links = links;
    this.targets = targets;
  }

  public async plan(
    ctx: Ro<RunContext>,
    root: string,
    name: string,
    kind: ArchiveEntryKind,
    linkname?: string,
  ): Promise<ResolvedTarget> {
    this.abort.check(ctx.signal);
    if (kind === this.symlinkKind && typeof linkname !== 'undefined') {
      this.links.check(linkname);
    }
    return await this.targets.resolve(
      ctx.sandbox,
      root,
      path.join(root, name),
      kind,
    );
  }
}
