import * as crypto from 'node:crypto';
import * as path from 'node:path';
import type { Buf, Ro } from '../core/readonly.js';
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
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
const cleanupDownload = async (
  handle: Ro<Awaited<ReturnType<typeof fs.open>>> | undefined,
  temp: string,
): Promise<void> => {
  await handle?.close().catch((): undefined => NO_VALUE);
  await fs.rm(temp, { force: true }).catch((): Extract<Exclude<undefined, never>, unknown> => NO_VALUE);
};
const writeDownload = async (
  plan: Exclude<Extract<Exclude<Ro<DownloadPlan>, never>, unknown>, never>,
  file: Exclude<Extract<Exclude<Extract<Ro<Awaited<ReturnType<typeof fs.open>>>, unknown>, never>, unknown>, never>,
): Promise<{ bytes: number; digests: Digests }> => {
  const hashers: Hashers = makeHashers(plan.checksum);
  const bytes: number = await consumeBody({
    reader: plan.reader,
    sink: async (chunk: Buf): Promise<void> => {
      hashers.update(chunk);
      await writeChunkFully(file, chunk);
    },
  });
  return { bytes, digests: hashers.digests() };
};
export const download = async (plan: Ro<DownloadPlan>): Promise<Downloaded> => {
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
