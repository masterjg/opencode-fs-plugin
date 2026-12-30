import * as path from 'node:path';
import { BoundedConcurrencyController } from '@/core/runtime/concurrency/bounded-concurrency-controller.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { DestinationServices as CopyDestinationServices } from '@/core/fs/copy/policy/destination-services.js';
import type { DirectoryRequest as CopyDirectoryRequest } from '@/core/fs/copy/operations/directory-request.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RuntimeParentDirectoryEnsurer } from '@/core/fs/copy/operations/runtime-parent-directory-ensurer.js';
import type { Stats } from 'node:fs';

/**
 * Copies directories recursively with bounded parallel child copies.
 */
export class BoundedDirectoryCopier {
  private readonly dependencies: Ro<BoundedDirectoryCopierDependencies>;

  private readonly initialCount: number = CollectionSizes.empty;

  /**
   * Creates the bounded directory copier instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<BoundedDirectoryCopierDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Copies the directory.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  public async copyDirectory(request: Ro<CopyDirectoryRequest>): Promise<number> {
    if (!(request.options.recursive ?? false)) {
      throw new FsError(
        `"${request.src}" is a directory; recursive is required.`,
        'not-file',
      );
    }
    const existing: Stats | undefined = await this.dependencies.optionalLstat.read(
      request.dest,
      request.limit,
    );
    this.dependencies.policy.assertNotSymlink(request.dest, existing);
    await this.dependencies.ensurer.ensureDirectory(request.dest, request.limit);
    const entries: string[] = await request.limit.run(
      async (): Promise<string[]> => await this.readEntries(request.src),
    );
    const copied: number = await this.copyEntries(request, entries);
    if (request.options.preserve ?? false) {
      await this.dependencies.preserver.preserve(
        request.dest,
        request.stats,
        request.limit,
      );
    }
    return CollectionSizes.single + copied;
  }

  /**
   * Copies the entries.
   *
   * @param request The request input.
   * @param entries The entries input.
   * @returns The resulting value.
   */
  private async copyEntries(
    request: Ro<CopyDirectoryRequest>,
    entries: readonly string[],
  ): Promise<number> {
    const controller: BoundedConcurrencyController = new BoundedConcurrencyController(
      Math.max(CollectionSizes.single, request.options.concurrency),
    );
    const results: number[] = await controller.map({
      items: entries,

      /**
       * Handles the mapper operation.
       *
       * @param name The name input.
       * @returns The resulting value.
       */
      mapper: async (name: string): Promise<number> => await request.copier.copyTree(
        path.join(request.src, name),
        path.join(request.dest, name),
        request.options,
      ),
    });
    return results.reduce((sum: number, value: number): number => sum + value, this.initialCount);
  }

  /**
   * Reads the entries.
   *
   * @param src The src input.
   * @returns The resulting value.
   */
  private async readEntries(src: string): Promise<string[]> {
    return await this.dependencies.calls.run(
      async (): Promise<string[]> => await this.dependencies.runtime.fs.readdir(src),
    );
  }
}

/**
 * Collaborators required by the bounded directory copier.
 */
interface BoundedDirectoryCopierDependencies extends CopyDestinationServices {
  readonly calls: Ro<FsCallRunner>;
  readonly ensurer: Ro<RuntimeParentDirectoryEnsurer>;
}
