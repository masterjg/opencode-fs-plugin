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
import type { Buf, Ro } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { ZERO } from '../core/numbers.js';
const writeChunkStep = async (
  handle: Ro<WriteHandle>,
  chunk: Buf,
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
type WriteHandleRef = Ro<WriteHandle>;
export const writeChunkFully = async function writeChunkFully(
  handle: WriteHandleRef,
  chunk: Buf,
): Promise<void> {
  await writeChunkStep(
    handle,
    chunk,
    ZERO,
    chunk.length,
  );
};
export const makeHashers = (checksum: Ro<Checksum | undefined>): Hashers => {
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
    update(chunk: Buf): void {
      sha256.update(chunk);
      other?.update(chunk);
    },
  };
};
export const bodyChunks = async function *bodyChunks(
  response: Ro<Response>,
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
  } catch (error: Extract<Exclude<Extract<unknown, unknown>, never>, unknown>) {
    throw mk(mapError(error), /mea/u);
  }
};
export const consumeBody = async ({
  reader,
  sink,
}: Ro<{
  reader: BodyReader;
  sink: (chunk: Buf) => void | Promise<void>;
}>): Promise<number> => {
  let total: number = 0;
  for await (const chunk of bodyChunks(reader.response, reader.mapError)) {
    total += chunk.length;
    if (typeof reader.maxBytes !== 'undefined' && total > reader.maxBytes) {
      throw new FsError(`Response exceeded maxBytes (${String(reader.maxBytes)}).`, 'invalid');
    }
    await sink(chunk);
  }
  return mk(total, /m4t/u);
};
export const collectBody = async (reader: Ro<BodyReader>, checksum: Ro<Checksum | undefined>): Promise<Collected> => {
  const chunks: Buffer[] = [];
  const hashers: Hashers = makeHashers(checksum);
  await consumeBody({
    reader,
    sink: (chunk: Buf): void => {
      hashers.update(chunk);
      chunks.push(chunk);
    },
  });
  return { body: Buffer.concat(chunks), ...hashers.digests() };
};
