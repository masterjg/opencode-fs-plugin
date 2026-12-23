import * as crypto from 'node:crypto';
import type {
  BodyReader,
  Checksum,
  Collected,
  Digests,
  ErrorMapper,
  Hashers,
  WriteHandle,
} from './curl-types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import { ZERO } from '../core/numbers.js';

/**
 * Writes every byte of a chunk; a zero-progress write fails instead of truncating.
 *
 * @param handle -
 * @param chunk -
 * @param position -
 * @param remaining -
 * @returns
 */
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

/**
 * Writes every byte of a chunk to a handle.
 *
 * @param handle - Destination handle.
 * @param chunk - Chunk bytes.
 * @returns Resolves once all bytes are written.
 */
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

/**
 * Builds checksum hashers for the requested checksum.
 *
 * @param checksum - Expected checksum, if any.
 * @returns The hashers.
 */
export const makeHashers = (checksum: DeepReadonly<Checksum | undefined>): Hashers => {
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
        const expected: string = `${checksum.algorithm}:${checksum.digest}`;
        const actualText: string = `${checksum.algorithm}:${String(actual)}`;
        throw new FsError(
          `Checksum mismatch: expected ${expected}, got ${actualText}.`,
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

/**
 * Iterates the non-empty body chunks of a response.
 *
 * @param response - HTTP response.
 * @param mapError - Request error mapper.
 * @returns Body chunks.
 */
export const bodyChunks = async function *bodyChunks(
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

/**
 * Streams the body through one sink, enforcing the optional byte cap.
 *
 * @param reader - Body reader with cap.
 * @param sink - Chunk sink.
 * @returns Total consumed bytes.
 */
export const consumeBody = async ({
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

/**
 * Collects a response body in memory with optional checksum verification.
 *
 * @param reader - Body reader.
 * @param checksum - Expected checksum, if any.
 * @returns Collected bytes and checksum fields.
 */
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
