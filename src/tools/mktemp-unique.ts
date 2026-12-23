import * as path from 'node:path';
import {
  errnoCode,
  fromErrno,
  FsError,
} from '../core/errors.js';
import { fs, getRuntime } from '../core/runtime.js';
import { OCTAL_600, OCTAL_700 } from '../core/numbers-base.js';
import {
  ONE,
  TWENTY,
  TWO,
  ZERO,
} from '../core/numbers.js';
import type { FileHandle } from 'node:fs/promises';

/** Parameters for one unique temporary path creation. */
export interface UniqueRequest {
  readonly dir: string;
  readonly directory: boolean;
  readonly prefix: string;
  readonly suffix: string | undefined;
  readonly tail: string;
}

/**
 * Exclusively create one candidate path.
 *
 * @param candidate - Candidate path.
 * @param directory - Whether to create a directory.
 * @returns Resolves once the path exists.
 */
const createAt = async (candidate: string, directory: boolean): Promise<void> => {
  if (directory) {
    await fs.mkdir(candidate, { mode: OCTAL_700 });
    return;
  }
  const handle: FileHandle = await fs.open(
    candidate,
    'wx',
    OCTAL_600,
  );
  await handle.close();
};

/**
 * Render the random run of a template at its requested width.
 *
 * @param length - Number of X characters to replace.
 * @returns Lowercase hex characters of the requested length.
 */
const randomToken = (length: number): string => getRuntime()
  .randomBytes(Math.ceil(length / TWO))
  .toString('hex')
  .slice(ZERO, length);

/**
 * Create a unique file or directory inside the base directory.
 *
 * @param request - Directory, name stem, and creation flags.
 * @param attempt - Current attempt number.
 * @returns The created temporary path.
 */
const createUniqueStep = async (
  request: UniqueRequest,
  attempt: number,
): Promise<string> => {
  if (attempt >= TWENTY) {
    throw new FsError('could not create a unique temporary path.', 'exists');
  }
  const candidate: string = path.join(
    request.dir,
    `${request.prefix}${randomToken(request.tail.length)}${request.suffix ?? ''}`,
  );
  try {
    await createAt(candidate, request.directory);
    return candidate;
  } catch (error: unknown) {
    if (errnoCode(error) === 'EEXIST') {
      return await createUniqueStep(request, attempt + ONE);
    }
    throw fromErrno(error);
  }
};

/**
 * Create a unique path with retry on collision.
 *
 * @param request - Directory, name stem, and creation flags.
 * @returns The created temporary path.
 */
export const createUnique = async (request: UniqueRequest): Promise<string> => await createUniqueStep(request, ZERO);
