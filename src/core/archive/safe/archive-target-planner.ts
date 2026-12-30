import * as path from 'node:path';
import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { RelativeLinkTargetChecker } from '@/core/archive/checks/relative-link-target-checker.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SandboxArchiveTargetResolver } from '@/core/archive/extraction/sandbox-archive-target-resolver.js';

const SYMLINK = 'symlink';

/**
 * Plans extraction targets after abort, symlink-target, and sandbox checks.
 */
export class ArchiveTargetPlanner {
  private readonly abort: Ro<AbortSignalChecking>;

  private readonly links: RelativeLinkTargetChecker;

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  private readonly targets: SandboxArchiveTargetResolver;

  /**
   * Creates the archive target planner instance.
   *
   * @param abort The abort input.
   * @param links The links input.
   * @param targets The targets input.
   */
  public constructor(
    abort: Ro<AbortSignalChecking> = new FsAbortSignalChecker(),
    links: RelativeLinkTargetChecker = new RelativeLinkTargetChecker(),
    targets: SandboxArchiveTargetResolver = new SandboxArchiveTargetResolver(),
  ) {
    this.abort = abort;
    this.links = links;
    this.targets = targets;
  }

  /**
   * Handles the plan operation.
   *
   * @param ctx The ctx input.
   * @param root The root input.
   * @param name The name input.
   * @param kind The kind input.
   * @param linkname The linkname input.
   * @returns The resulting value.
   */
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
