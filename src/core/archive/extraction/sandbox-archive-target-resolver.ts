import type { EntryKind as ArchiveEntryKind } from '@/core/archive/shared/entry-kind.js';
import { FsError } from '@/core/errors/fs-error.js';
import { LexicalSubpathChecker } from '@/core/fs/paths/operations/lexical-subpath-checker.js';
import { NotFoundTolerantStatsReader } from '@/core/fs/paths/metadata/not-found-tolerant-stats-reader.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Stats } from 'node:fs';

const SYMLINK = 'symlink';

/**
 * Resolves archive destinations while refusing symlink and root-escape hazards.
 */
export class SandboxArchiveTargetResolver {
  private readonly paths: LexicalSubpathChecker = new LexicalSubpathChecker();

  private readonly stats: NotFoundTolerantStatsReader = new NotFoundTolerantStatsReader();

  private readonly symlinkKind: ArchiveEntryKind = SYMLINK;

  /**
   * Resolves the configured value.
   *
   * @param sandbox The sandbox input.
   * @param root The root input.
   * @param destination The destination input.
   * @param kind The kind input.
   * @returns The resulting value.
   */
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

  /**
   * Asserts the existing.
   *
   * @param destination The destination input.
   * @param kind The kind input.
   * @param stats The stats input.
   */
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
