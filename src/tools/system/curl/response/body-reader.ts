import { Buffer } from 'node:buffer';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { Accumulator as CurlBodyAccumulator } from '@/tools/system/curl/body/accumulator.js';
import type { Digests as CurlBodyDigests } from '@/tools/system/curl/body/digests.js';
import type { ReadRequest as CurlBodyReadRequest } from '@/tools/system/curl/body/read-request.js';
import type { CollectedBody as CurlCollectedBody } from '@/tools/system/curl/collected-body.js';
import type { DigestingStream as CurlDigestingStream } from '@/tools/system/curl/transfer/digesting-stream.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Collects or streams response chunks with hashing and byte limits.
 */
export class BodyReader {
  private readonly reader: BufferedStreamReader;

  /**
   * Creates the body reader instance.
   *
   * @param reader The reader input.
   */
  public constructor(
    reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer()),
  ) {
    this.reader = reader;
  }

  /**
   * Streams response chunks with progressive byte counts and final digests.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  public static digestStream(request: Ro<CurlBodyReadRequest>): CurlDigestingStream {
    const state: CurlBodyAccumulator = new CurlBodyAccumulator(request.checksum);
    return {
      /**
       * Handles the bytes operation.
       *
       * @returns The resulting value.
       */
      bytes: (): number => state.bytes(),

      /**
       * Handles the digests operation.
       *
       * @returns The resulting value.
       */
      digests: (): CurlBodyDigests => state.digester.digests(),
      stream: BodyReader.digestingChunks(request, state),
    };
  }

  /**
   * Handles the digesting chunks operation.
   *
   * @param request The request input.
   * @param state The state input.
   * @yields The generated value.
   */
  private static async *digestingChunks(
    request: Ro<CurlBodyReadRequest>,
    state: Ro<CurlBodyAccumulator>,
  ): AsyncGenerator<Buffer> {
    for await (const chunk of BodyReader.responseChunks(request)) {
      state.add(chunk.length);
      state.digester.update(chunk);
      yield chunk;
    }
  }

  /**
   * Handles the response chunks operation.
   *
   * @param request The request input.
   * @yields The generated value.
   */
  private static async *responseChunks(request: Ro<CurlBodyReadRequest>): AsyncGenerator<Buffer> {
    const body: AsyncIterable<Uint8Array> | null = request.response.body;
    if (body === null) {
      return;
    }
    let total: number = CollectionSizes.empty;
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

  /**
   * Collects the configured value.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  public async collect(request: Ro<CurlBodyReadRequest>): Promise<CurlCollectedBody> {
    const state: CurlBodyAccumulator = new CurlBodyAccumulator(request.checksum);
    const body: Buffer = await this.reader.collect(
      BodyReader.digestingChunks(request, state),
    );
    return { body, ...state.digester.digests() };
  }
}
