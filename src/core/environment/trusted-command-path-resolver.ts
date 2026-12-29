import * as path from 'node:path';
import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Stats } from 'node:fs';
import type { StrictOptionEntryParser } from '@/core/environment/strict-option-entry-parser.js';

interface CommandPathFailure {
  readonly error: FsError;
  readonly ok: false;
}

interface CommandPathSuccess {
  readonly ok: true;
  readonly real: string;
}

type CommandPathResult = CommandPathFailure | CommandPathSuccess;

/** Validates absolute command roots outside the project and filesystem root. */
export class TrustedCommandPathResolver {
  private readonly dependencies: Ro<CommandPathResolverDependencies>;

  public constructor(dependencies: Ro<CommandPathResolverDependencies>) {
    this.dependencies = dependencies;
  }

  private static isWithinRoot(root: string, candidate: string): boolean {
    const relative: string = path.relative(root, candidate);
    if (relative.length === CollectionSizes.empty) {
      return true;
    }
    return relative !== '..'
      && !relative.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relative);
  }

  public async resolve(
    raw: unknown,
    sandboxRoot: string,
    concurrency: number,
  ): Promise<readonly string[]> {
    const entries: readonly unknown[] = this.dependencies.entries.entries(
      raw,
      'commandPaths must be an array of absolute directory paths.',
    );

    const root: string = path.parse(sandboxRoot).root;

    const controller: BoundedConcurrencyController = new BoundedConcurrencyController(concurrency);

    const results: CommandPathResult[] = await controller.map({
      items: entries,
      mapper: async (entry: unknown): Promise<CommandPathResult> => await this.resolveEntry(
        entry,
        root,
        sandboxRoot,
      ),
    });

    const resolved: Set<string> = new Set<string>();
    for (const result of results) {
      if (!result.ok) {
        throw result.error;
      }
      resolved.add(result.real);
    }
    return [...resolved];
  }

  private async assertCommandPathRoot(
    real: string,
    entry: string,
    root: string,
    projectRoot: string,
  ): Promise<void> {
    const stats: Stats = await this.dependencies.runtime.fs.stat(real);
    if (!stats.isDirectory()) {
      throw new FsError(`commandPaths entry is not a directory: "${entry}".`, 'not-directory');
    }
    if (real === root) {
      throw new FsError(`commandPaths must not be the filesystem root: "${entry}".`, 'invalid');
    }
    if (TrustedCommandPathResolver.isWithinRoot(projectRoot, real)) {
      throw new FsError(`commandPaths must not be the project root or inside it: "${entry}".`, 'invalid');
    }
  }

  private normalizeError(error: unknown): FsError {
    return FsError.is(error)
      ? error
      : this.dependencies.errors.from(error, 'access');
  }

  private async realPath(candidate: string): Promise<string> {
    try {
      return await this.dependencies.runtime.fs.realpath(candidate);
    } catch (error: unknown) {
      if (!this.dependencies.errors.isMissing(error)) {
        throw this.dependencies.errors.from(error, 'access');
      }
      throw new FsError(`commandPaths entry not found: "${candidate}".`, 'not-found');
    }
  }

  private async resolveEntry(
    entry: unknown,
    root: string,
    projectRoot: string,
  ): Promise<CommandPathResult> {
    try {
      const candidate: string = this.dependencies.entries.string(entry, 'commandPaths');
      if (!path.isAbsolute(candidate)) {
        throw new FsError(
          `commandPaths entry must be an absolute directory path: "${candidate}".`,
          'invalid',
        );
      }
      const real: string = await this.realPath(candidate);
      await this.assertCommandPathRoot(
        real,
        candidate,
        root,
        projectRoot,
      );
      return { ok: true, real };
    } catch (error: unknown) {
      return { error: this.normalizeError(error), ok: false };
    }
  }
}

/** Collaborators required by the trusted command-path resolver. */
interface CommandPathResolverDependencies {
  readonly entries: Ro<StrictOptionEntryParser>;
  readonly errors: Ro<ErrorNormalizer>;
  readonly runtime: Ro<Runtime>;
}
