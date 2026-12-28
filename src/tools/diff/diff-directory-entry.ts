import type { AbortSignalChecking } from '@/core/runtime/abort/abort-signal-checking.js';
import type { DiffEntry } from './diff-entry.js';
import type { DiffInput } from './diff-input.js';
import type { DiffPair } from './diff-pair.js';
import type { DirectoryEntryFinder } from './directory-entry-finder.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { FsCallRunner } from '@/core/fs/paths/fs-call-runner.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import type { PermissionEntry } from '@/core/permissions/permission-entry.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const ONLY_PREFIX = 'Only in ';

/** Finds diff directory names, missing entries, and file contents. */
export class DiffDirectoryEntry implements DirectoryEntryFinder {
  private readonly boundaryResolver: ParentDirectoryBoundaryResolver = new ParentDirectoryBoundaryResolver();

  private readonly calls: FsCallRunner = new ErrorMappingFsCallRunner(new ErrnoErrorNormalizer());

  private readonly onlyPrefix: string = ONLY_PREFIX;

  private readonly signalChecker: AbortSignalChecking = new FsAbortSignalChecker();

  private static isExcluded(name: string, exclude: readonly string[] | undefined): boolean {
    const patterns: readonly string[] = exclude ?? [];
    return patterns.some((pattern: string): boolean => name.includes(pattern.replaceAll('*', '')));
  }

  /** Collects sorted-unique names from both directories with excludes applied. */
  public async collectNames(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    dirs: readonly string[],
  ): Promise<Set<string>> {
    this.signalChecker.check(ctx.signal);
    const names: Set<string> = new Set<string>();
    await ctx.tasks.eachSequential(dirs, async (dir: string): Promise<void> => {
      this.signalChecker.check(ctx.signal);
      const entries: string[] = await this.calls.run(
        async (): Promise<string[]> => await ctx.runtime.fs.readdir(dir),
      );
      for (const name of entries) {
        this.signalChecker.check(ctx.signal);
        if (DiffDirectoryEntry.isExcluded(name, input.exclude)) {
          continue;
        }
        names.add(name);
      }
    });
    return names;
  }

  /** Builds the text entry for a name present only in one directory. */
  public missingItem(
    pair: Ro<DiffPair>,
    name: string,
    leftExists: boolean,
  ): DiffEntry {
    const source: string = leftExists ? pair.left : pair.right;
    return { kind: 'text', text: `${this.onlyPrefix}${source}: ${name}\n` };
  }

  /** Reads one diff file, authorizing symlink referents separately. */
  public async readFile(ctx: Ro<RunContext>, file: string): Promise<Buffer> {
    const stats = await this.calls.run(
      async (): Promise<{ isSymbolicLink: () => boolean }> => await ctx.runtime.fs.lstat(file),
    );
    if (stats.isSymbolicLink()) {
      const target = await ctx.sandbox.resolveFollow(file);
      const entry: PermissionEntry = {
        boundary: this.boundaryResolver.resolve(target.full),
        target,
      };
      await ctx.permission.assert([entry]);
      return await this.calls.run(
        async (): Promise<Buffer> => await ctx.runtime.fs.readFile(target.full),
      );
    }
    return await this.calls.run(
      async (): Promise<Buffer> => await ctx.runtime.fs.readFile(file),
    );
  }
}
