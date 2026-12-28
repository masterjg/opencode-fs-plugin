import { Buffer } from 'node:buffer';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import type { CurlBodyDigester } from './curl-body-digester.js';
import type { CurlBodyDigests } from './curl-body-digests.js';
import type { CurlBodyReader } from './curl-body-reader.js';
import type { CurlBodyReadRequest } from './curl-body-read-request.js';
import type { CurlBodyState } from './curl-body-state.js';
import { CurlChecksumBodyHasher } from './curl-checksum-body-hasher.js';
import type { CurlCollectedBody } from './curl-collected-body.js';
import type { CurlDigestingStream } from './curl-digesting-stream.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Collects or streams response chunks with hashing and byte limits. */
export class CurlResponseBodyReader implements CurlBodyReader {
  private readonly reader: Ro<StreamReader>;

  private readonly zero: number = ZERO;

  public constructor(
    reader: Ro<StreamReader> = new BufferedStreamReader(new ErrnoErrorNormalizer()),
  ) {
    this.reader = reader;
  }

  private static async *digestingChunks(
    request: Ro<CurlBodyReadRequest>,
    state: Ro<CurlBodyState>,
  ): AsyncGenerator<Buffer> {
    for await (const chunk of CurlResponseBodyReader.responseChunks(request)) {
      state.add(chunk.length);
      state.digester.update(chunk);
      yield chunk;
    }
  }

  private static async *responseChunks(request: Ro<CurlBodyReadRequest>): AsyncGenerator<Buffer> {
    const body: AsyncIterable<Uint8Array> | null = request.response.body;
    if (body === null) {
      return;
    }
    let total: number = ZERO;
    try {
      for await (const chunk of body) {
        const data: Buffer = Buffer.from(chunk);
        total += data.length;
        if (typeof request.maxBytes !== 'undefined' && total > request.maxBytes) {
          throw new FsError(`Response exceeded maxBytes (${String(request.maxBytes)}).`, 'invalid');
        }
        yield data;
      }
    } catch (error: unknown) {
      throw request.errors.map(error);
    }
  }

  public async collect(request: Ro<CurlBodyReadRequest>): Promise<CurlCollectedBody> {
    const state: CurlBodyState = this.state(request);
    const body: Buffer = await this.reader.collect(
      CurlResponseBodyReader.digestingChunks(request, state),
    );
    return { body, ...state.digester.digests() };
  }

  public digestStream(request: Ro<CurlBodyReadRequest>): CurlDigestingStream {
    const state: CurlBodyState = this.state(request);
    return {
      bytes: (): number => state.bytes(),
      digests: (): CurlBodyDigests => state.digester.digests(),
      stream: CurlResponseBodyReader.digestingChunks(request, state),
    };
  }

  private state(request: Ro<CurlBodyReadRequest>): CurlBodyState {
    let bytes: number = this.zero;
    const digester: Ro<CurlBodyDigester> = new CurlChecksumBodyHasher(request.checksum);
    return {
      add: (count: number): void => {
        bytes += count;
      },
      bytes: (): number => bytes,
      digester,
    };
  }
}
