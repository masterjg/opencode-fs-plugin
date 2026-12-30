import type { SignalChecking as AbortSignalChecking } from '@/core/runtime/abort/signal-checking.js';
import type { Entry as DiffEntry } from '@/tools/text/compare/diff/entry.js';
import type { Input as DiffInput } from '@/tools/text/compare/diff/input.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import { ParentDirectoryBoundaryResolver } from '@/core/fs/output/parent-directory-boundary-resolver.js';
import type { PathPair } from '@/core/contracts/path-pair.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const ONLY_PREFIX = 'Only in ';

/**
 * Finds diff directory names, missing entries, and file contents.
 */
export class Entry {
  private readonly boundaryResolver: ParentDirectoryBoundaryResolver = new ParentDirectoryBoundaryResolver();

  private readonly calls: FsCallRunner = new ErrorMappingFsCallRunner(new ErrnoErrorNormalizer());

  private readonly onlyPrefix: string = ONLY_PREFIX;

  private readonly signalChecker: AbortSignalChecking = new FsAbortSignalChecker();

  /**
   * Checks the excluded condition.
   *
   * @param name The name input.
   * @param exclude The exclude input.
   * @returns The resulting value.
   */
  private static isExcluded(name: string, exclude: readonly string[] | undefined): boolean {
    const patterns: readonly string[] = exclude ?? [];
    return patterns.some((pattern: string): boolean => name.includes(pattern.replaceAll('*', '')));
  }

  /**
   * Collects sorted-unique names from both directories with excludes applied.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param dirs The dirs input.
   * @returns The resulting value.
   */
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
        if (Entry.isExcluded(name, input.exclude)) {
          continue;
        }
        names.add(name);
      }
    });
    return names;
  }

  /**
   * Builds the text entry for a name present only in one directory.
   *
   * @param pair The pair input.
   * @param name The name input.
   * @param leftExists The left exists input.
   * @returns The resulting value.
   */
  public missingItem(
    pair: Ro<PathPair>,
    name: string,
    leftExists: boolean,
  ): DiffEntry {
    const source: string = leftExists ? pair.left : pair.right;
    return { kind: 'text', text: `${this.onlyPrefix}${source}: ${name}\n` };
  }

  /**
   * Reads one diff file, authorizing symlink referents separately.
   *
   * @param ctx The ctx input.
   * @param file The file input.
   * @returns The resulting value.
   */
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
