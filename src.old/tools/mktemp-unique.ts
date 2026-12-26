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

export type UniqueRequest = { readonly dir: string; readonly directory: boolean }
  & { readonly prefix: string; readonly suffix: string | undefined }
  & { readonly tail: string };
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
const randomToken = (length: number): string => getRuntime()
  .randomBytes(Math.ceil(length / TWO))
  .toString('hex')
  .slice(ZERO, length);
const createUniqueStep = async (request: UniqueRequest, attempt: number): Promise<string> => {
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
export const createUnique = async (request: UniqueRequest): Promise<string> => await createUniqueStep(request, ZERO);
