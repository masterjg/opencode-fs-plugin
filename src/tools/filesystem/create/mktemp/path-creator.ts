import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { FileHandle } from 'node:fs/promises';
import { FsError } from '@/core/errors/fs-error.js';
import type { PathRequest as MktempPathRequest } from '@/tools/filesystem/create/mktemp/path-request.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { UniqueSuffixMaker } from '@/tools/filesystem/create/mktemp/unique-suffix-maker.js';

const MAX_UNIQUE_ATTEMPTS = 20;

const PRIVATE_DIRECTORY_MODE = 0o700;

const PRIVATE_FILE_MODE = 0o600;

const WRITE_EXCLUSIVE = 'wx';

/**
 * Creates unique temporary files or directories, retrying on collisions.
 */
export class PathCreator {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly maxAttempts: number = MAX_UNIQUE_ATTEMPTS;

  private readonly runtime: Ro<Runtime>;

  private readonly suffixes: UniqueSuffixMaker;

  /**
   * Creates the path creator instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
    this.suffixes = new UniqueSuffixMaker(runtime);
  }

  /**
   * Creates the configured value.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  public async create(request: MktempPathRequest): Promise<string> {
    return await this.createStep(request, SequenceIndexes.first);
  }

  /**
   * Handles the candidate operation.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  private candidate(request: MktempPathRequest): string {
    return path.join(
      request.dir,
      `${request.prefix}${this.suffixes.suffix(request.tail.length)}${request.suffix ?? ''}`,
    );
  }

  /**
   * Creates the at.
   *
   * @param candidate The candidate input.
   * @param directory The directory input.
   */
  private async createAt(candidate: string, directory: boolean): Promise<void> {
    if (directory) {
      await this.runtime.fs.mkdir(candidate, { mode: PRIVATE_DIRECTORY_MODE });
      return;
    }
    const handle: FileHandle = await this.runtime.fs.open(
      candidate,
      WRITE_EXCLUSIVE,
      PRIVATE_FILE_MODE,
    );
    await handle.close();
  }

  /**
   * Creates the step.
   *
   * @param request The request input.
   * @param attempt The attempt input.
   * @returns The resulting value.
   */
  private async createStep(request: MktempPathRequest, attempt: number): Promise<string> {
    if (attempt >= this.maxAttempts) {
      throw new FsError('could not create a unique temporary path.', 'exists');
    }
    const candidate: string = this.candidate(request);
    try {
      await this.createAt(candidate, request.directory);
      return candidate;
    } catch (error: unknown) {
      if (this.errors.code(error) === 'EEXIST') {
        return await this.createStep(request, attempt + SequenceIndexes.next);
      }
      throw this.errors.from(error);
    }
  }
}
