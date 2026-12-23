import * as crypto from 'node:crypto';
import * as path from 'node:path';
import {
  type BodyReader,
  type Checksum,
  type Collected,
  type Digests,
  type Downloaded,
  type DownloadPlan,
  type ErrorMapper,
  type Hashers,
  SNIPPET_BYTES,
  type StatusCheck,
  type WriteHandle,
} from './curl-types.js';
import { fromErrno, FsError } from '../core/errors.js';
import {
  NUMBER_300,
  NUMBER_400,
  SIX,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';

/** Writes every byte of a chunk; a zero-progress write fails instead of truncating. @param handle - @param chunk - @returns */
const writeChunkStep = async (
  handle: DeepReadonly<WriteHandle>,
  chunk: DeepReadonly<Buffer>,
  position: number,
  remaining: number,
): Promise<void> => {
  if (remaining <= ZERO) {
    return;
  }
  const result: { bytesWritten: number } = await handle.write(
    chunk,
    position,
    remaining,
  );
  if (result.bytesWritten <= ZERO) {
    throw new FsError('Download write made no progress.', 'io');
  }
  await writeChunkStep(
    handle,
    chunk,
    position + result.bytesWritten,
    remaining - result.bytesWritten,
  );
};
export const writeChunkFully = async (
  handle: DeepReadonly<WriteHandle>,
  chunk: DeepReadonly<Buffer>,
): Promise<void> => {
  await writeChunkStep(
    handle,
    chunk,
    ZERO,
    chunk.length,
  );
};

/** @param checksum - @returns */
const makeHashers = (checksum: DeepReadonly<Checksum | undefined>): Hashers => {
  const sha256: crypto.Hash = crypto.createHash('sha256');
  const other: crypto.Hash | undefined
    = typeof checksum === 'undefined' || checksum.algorithm === 'sha256'
      ? NO_VALUE
      : crypto.createHash(checksum.algorithm);
  return {
    digests(): Digests {
      const sha256Hex: string = sha256.digest('hex');
      let actual: string | undefined = NO_VALUE;
      if (typeof checksum !== 'undefined') {
        actual = typeof other === 'undefined' ? sha256Hex : other.digest('hex');
      }
      if (typeof checksum !== 'undefined' && actual !== checksum.digest) {
        throw new FsError(
          `Checksum mismatch: expected ${checksum.algorithm}:${checksum.digest}, got ${checksum.algorithm}:${String(actual)}.`,
          'checksum',
        );
      }
      return { checksum: actual, sha256: sha256Hex };
    },
    update(chunk: DeepReadonly<Buffer>): void {
      sha256.update(chunk);
      other?.update(chunk);
    },
  };
};

/** @param response - @param mapError - @returns */
const bodyChunks = async function *bodyChunks(
  response: DeepReadonly<Response>,
  mapError: ErrorMapper,
): AsyncGenerator<Buffer> {
  if (response.body === null) {
    return;
  }
  const body: AsyncIterable<Uint8Array> = response.body;
  try {
    for await (const chunk of body) {
      yield Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    }
  } catch (error: unknown) {
    throw mapError(error);
  }
};

/** Streams the body through one sink, enforcing the optional byte cap. @param reader - @param sink - @returns */
const consumeBody = async ({
  reader,
  sink,
}: DeepReadonly<{
  reader: BodyReader;
  sink: (chunk: DeepReadonly<Buffer>) => void | Promise<void>;
}>): Promise<number> => {
  let total: number = 0;
  for await (const chunk of bodyChunks(reader.response, reader.mapError)) {
    total += chunk.length;
    if (typeof reader.maxBytes !== 'undefined' && total > reader.maxBytes) {
      throw new FsError(`Response exceeded maxBytes (${String(reader.maxBytes)}).`, 'invalid');
    }
    await sink(chunk);
  }
  return total;
};

/** @param reader - @param checksum - @returns */
export const collectBody = async (
  reader: DeepReadonly<BodyReader>,
  checksum: DeepReadonly<Checksum | undefined>,
): Promise<Collected> => {
  const chunks: Buffer[] = [];
  const hashers: Hashers = makeHashers(checksum);
  await consumeBody({
    reader,
    sink: (chunk: DeepReadonly<Buffer>): void => {
      hashers.update(chunk);
      chunks.push(chunk);
    },
  });
  return { body: Buffer.concat(chunks), ...hashers.digests() };
};

/** Downloads the body to a temp file, then renames it. @returns */
export const download = async ({
  full,
  reader,
  checksum,
}: DeepReadonly<DownloadPlan>): Promise<Downloaded> => {
  const directory: string = path.dirname(full);
  const temp: string = path.join(directory, `.${path.basename(full)}.${crypto.randomBytes(SIX).toString('hex')}.part`);
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
  try {
    const file: Awaited<ReturnType<typeof fs.open>> = await fs.open(temp, 'wx');
    handle = file;
    const hashers: Hashers = makeHashers(checksum);
    const bytes: number = await consumeBody({
      reader,
      sink: async (chunk: DeepReadonly<Buffer>): Promise<void> => {
        hashers.update(chunk);
        await writeChunkFully(file, chunk);
      },
    });
    await file.close();
    handle = NO_VALUE;
    const digests: Digests = hashers.digests();
    await fs.rename(temp, full);
    return {
      body: Buffer.alloc(ZERO),
      bytes,
      ...digests,
    };
  } catch (error: unknown) {
    await handle?.close().catch((): undefined => NO_VALUE);
    await fs.rm(temp, { force: true }).catch((): undefined => NO_VALUE);
    if (error instanceof FsError) {
      throw error;
    }
    throw fromErrno(error);
  }
};

/** Reads a short body snippet from a failed response. @param response - Failed response. @param mapError - Request error mapper. @returns Trimmed body text. */
const readSnippet = async (response: DeepReadonly<Response>, mapError: ErrorMapper): Promise<string> => {
  const chunks: Buffer[] = [];
  let total: number = 0;
  for await (const chunk of bodyChunks(response, mapError)) {
    chunks.push(chunk);
    total += chunk.length;
    if (total >= SNIPPET_BYTES) {
      break;
    }
  }
  return Buffer.concat(chunks).subarray(ZERO, SNIPPET_BYTES)
    .toString('utf8')
    .trim();
};

/** @param check - @returns */
const manualRedirect = (input: DeepReadonly<StatusCheck['input']>, status: number): boolean =>
  !(input.followRedirects ?? true) && status >= NUMBER_300 && status < NUMBER_400;

const statusErrorText = (response: DeepReadonly<Response>, finalUrl: string, snippet: string): string => {
  const base: string = [
    `HTTP ${String(response.status)}`,
    response.statusText,
    `for ${finalUrl}`,
  ].join(' ');
  return snippet.length > ZERO ? `${base}: ${snippet}` : base;
};

export const assertHttpStatus = async ({
  response,
  finalUrl,
  input,
  mapError,
}: DeepReadonly<StatusCheck>): Promise<void> => {
  if (response.ok || manualRedirect(input, response.status) || !(input.failOnError ?? true)) {
    return;
  }
  const snippet: string = await readSnippet(response, mapError);
  throw new FsError(statusErrorText(
    response,
    finalUrl,
    snippet,
  ), 'io');
};
