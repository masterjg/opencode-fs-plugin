import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { FileHandle } from 'node:fs/promises';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { PathRequest as MktempPathRequest } from './path-request.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { UniqueSuffixMaker } from './unique-suffix-maker.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const MAX_UNIQUE_ATTEMPTS = 20;
const OCTAL_600 = 0o600;
const OCTAL_700 = 0o700;
const WRITE_EXCLUSIVE = 'wx';

/** Creates unique temporary files or directories, retrying on collisions. */
export class PathCreator {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly maxAttempts: number = MAX_UNIQUE_ATTEMPTS;

  private readonly runtime: Ro<Runtime>;

  private readonly suffixes: UniqueSuffixMaker;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
    this.suffixes = new UniqueSuffixMaker(runtime);
  }

  public async create(request: MktempPathRequest): Promise<string> {
    return await this.createStep(request, ZERO);
  }

  private candidate(request: MktempPathRequest): string {
    return path.join(
      request.dir,
      `${request.prefix}${this.suffixes.suffix(request.tail.length)}${request.suffix ?? ''}`,
    );
  }

  private async createAt(candidate: string, directory: boolean): Promise<void> {
    if (directory) {
      await this.runtime.fs.mkdir(candidate, { mode: OCTAL_700 });
      return;
    }
    const handle: FileHandle = await this.runtime.fs.open(
      candidate,
      WRITE_EXCLUSIVE,
      OCTAL_600,
    );
    await handle.close();
  }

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
        return await this.createStep(request, attempt + ONE);
      }
      throw this.errors.from(error);
    }
  }
}
