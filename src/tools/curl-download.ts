import * as crypto from 'node:crypto';
import * as path from 'node:path';
import {
  consumeBody,
  makeHashers,
  writeChunkFully,
} from './curl-body.js';
import type {
  Digests,
  Downloaded,
  DownloadPlan,
  Hashers,
} from './curl-types.js';
import { fromErrno, FsError } from '../core/errors.js';
import { SIX, ZERO } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';

/**
 * Closes a partial download handle and removes the temp file.
 *
 * @param handle - Open file handle, if any.
 * @param temp - Temporary file path.
 * @returns Nothing.
 */
const cleanupDownload = async (
  handle: DeepReadonly<Awaited<ReturnType<typeof fs.open>>> | undefined,
  temp: string,
): Promise<void> => {
  await handle?.close().catch((): undefined => NO_VALUE);
  await fs.rm(temp, { force: true }).catch((): undefined => NO_VALUE);
};

/**
 * Streams a response body into a download file and computes checksums.
 *
 * @param plan - Download plan.
 * @param file - Open destination file handle.
 * @returns Byte count and digest fields.
 */
const writeDownload = async (
  plan: DeepReadonly<DownloadPlan>,
  file: DeepReadonly<Awaited<ReturnType<typeof fs.open>>>,
): Promise<{ bytes: number; digests: Digests }> => {
  const hashers: Hashers = makeHashers(plan.checksum);
  const bytes: number = await consumeBody({
    reader: plan.reader,
    sink: async (chunk: DeepReadonly<Buffer>): Promise<void> => {
      hashers.update(chunk);
      await writeChunkFully(file, chunk);
    },
  });
  return { bytes, digests: hashers.digests() };
};

/**
 * Downloads the body to a temp file, then renames it.
 *
 * @param plan - Download plan.
 * @returns Downloaded metadata.
 */
export const download = async (plan: DeepReadonly<DownloadPlan>): Promise<Downloaded> => {
  const full: string = plan.full;
  const directory: string = path.dirname(full);
  const temp: string = path.join(directory, `.${path.basename(full)}.${crypto.randomBytes(SIX).toString('hex')}.part`);
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
  try {
    const file: Awaited<ReturnType<typeof fs.open>> = await fs.open(temp, 'wx');
    handle = file;
    const result: { bytes: number; digests: Digests } = await writeDownload(plan, file);
    await file.close();
    handle = NO_VALUE;
    await fs.rename(temp, full);
    return {
      body: Buffer.alloc(ZERO),
      bytes: result.bytes,
      ...result.digests,
    };
  } catch (error: unknown) {
    await cleanupDownload(handle, temp);
    if (error instanceof FsError) {
      throw error;
    }
    throw fromErrno(error);
  }
};
