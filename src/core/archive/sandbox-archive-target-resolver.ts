import type { ArchiveEntryKind } from './archive-entry-kind.js';
import type { ArchiveTargetResolving } from './archive-target-resolving.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { LexicalSubpathChecker } from '@/core/fs/paths/lexical-subpath-checker.js';
import { NotFoundTolerantStatsReader } from '@/core/fs/paths/not-found-tolerant-stats-reader.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/sandbox.js';
import type { SandboxOptionalStatsReader } from '@/core/fs/paths/sandbox-optional-stats-reader.js';
import type { Stats } from 'node:fs';

const SYMLINK = 'symlink';

/** Resolves archive destinations while refusing symlink and root-escape hazards. */
export class SandboxArchiveTargetResolver implements ArchiveTargetResolving {
  private readonly paths: LexicalSubpathChecker = new LexicalSubpathChecker();

  private readonly stats: Ro<SandboxOptionalStatsReader> = new NotFoundTolerantStatsReader();

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  public async resolve(
    sandbox: Ro<Sandbox>,
    root: string,
    destination: string,
    kind: ArchiveEntryKind,
  ): Promise<ResolvedTarget> {
    const target: ResolvedTarget = await sandbox.resolveForCreate(destination);
    const existing: Stats | undefined = await this.stats.read(
      sandbox,
      target.full,
      destination,
    );
    if (typeof existing !== 'undefined') {
      this.assertExisting(
        destination,
        kind,
        existing,
      );
    }
    if (!this.paths.contains(root, target.full) && !target.outside) {
      throw new FsError(
        `Blocked archive path: "${destination}" escapes the extraction root.`,
        'archive',
      );
    }
    return target;
  }

  private assertExisting(
    destination: string,
    kind: ArchiveEntryKind,
    stats: Ro<Stats>,
  ): void {
    if (stats.isSymbolicLink()) {
      throw new FsError(
        `Blocked archive path: "${destination}" is a symbolic link.`,
        'archive',
      );
    }
    if (kind === this.symlinkKind) {
      throw new FsError(
        `Blocked archive path: "${destination}" already exists.`,
        'archive',
      );
    }
  }
}
