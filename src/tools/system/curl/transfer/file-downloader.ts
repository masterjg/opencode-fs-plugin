import * as path from 'node:path';
import type { Digests as CurlBodyDigests } from '@/tools/system/curl/body/digests.js';
import type { DigestingStream as CurlDigestingStream } from '@/tools/system/curl/transfer/digesting-stream.js';
import type { Downloaded as CurlDownloaded } from '@/tools/system/curl/transfer/downloaded.js';
import type { DownloadRequest as CurlDownloadRequest } from '@/tools/system/curl/transfer/download-request.js';
import { BodyReader as CurlResponseBodyReader } from '@/tools/system/curl/response/body-reader.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FileStreamWriter } from '@/core/runtime/stream/file-stream-writer.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import { NormalizingErrorMapper } from '@/core/execution/normalizing-error-mapper.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

const TEMP_SUFFIX_BYTES = 6;

interface DownloadFailureSink {
  readonly fail: (error: Ro<FsError>) => void;
  readonly value: () => FsError | undefined;
}

/**
 * Downloads response bodies through a temp file and atomic rename.
 */
export class FileDownloader extends RuntimeService {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly mapper: Ro<NormalizingErrorMapper> = new NormalizingErrorMapper(this.errors);

  private readonly writer: FileStreamWriter;

  /**
   * Creates the file downloader instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    this.writer = new FileStreamWriter(runtime, this.errors);
  }

  /**
   * Handles the sink operation.
   *
   * @returns The resulting value.
   */
  private static sink(): DownloadFailureSink {
    let failure: FsError | undefined = NO_VALUE;
    return {
      /**
       * Handles the fail operation.
       *
       * @param error The error input.
       */
      fail: (error: Ro<FsError>): void => {
        failure = error;
      },

      /**
       * Handles the value operation.
       *
       * @returns The resulting value.
       */
      value: (): FsError | undefined => failure,
    };
  }

  /**
   * Handles the download operation.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  public async download(request: Ro<CurlDownloadRequest>): Promise<CurlDownloaded> {
    const temp: string = this.tempPath(request.full);
    try {
      return await this.writeDownload(request, temp);
    } catch (error: unknown) {
      await this.cleanup(temp);
      if (FsError.is(error)) {
        throw error;
      }
      throw this.errors.from(error);
    }
  }

  /**
   * Handles the cleanup operation.
   *
   * @param temp The temp input.
   */
  private async cleanup(temp: string): Promise<void> {
    await this.runtime.fs.rm(temp, { force: true }).catch((): undefined => NO_VALUE);
  }

  /**
   * Handles the guarded chunks operation.
   *
   * @param source The source input.
   * @param failure The failure input.
   * @yields The generated value.
   */
  private async *guardedChunks(
    source: Ro<AsyncIterable<Buffer>>,
    failure: Ro<DownloadFailureSink>,
  ): AsyncGenerator<Buffer> {
    try {
      for await (const chunk of source) {
        yield chunk;
      }
    } catch (error: unknown) {
      failure.fail(this.mapper.map(error));
    }
  }

  /**
   * Handles the temp path operation.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  private tempPath(full: string): string {
    const directory: string = path.dirname(full);
    const name: string = `.${path.basename(full)}.${this.runtime.randomBytes(TEMP_SUFFIX_BYTES).toString('hex')}.part`;
    return path.join(directory, name);
  }

  /**
   * Writes the download.
   *
   * @param request The request input.
   * @param temp The temp input.
   * @returns The resulting value.
   */
  private async writeDownload(request: Ro<CurlDownloadRequest>, temp: string): Promise<CurlDownloaded> {
    const digesting: CurlDigestingStream = CurlResponseBodyReader.digestStream({
      checksum: request.checksum,
      errors: request.errors,
      maxBytes: request.maxBytes,
      response: request.response,
    });
    const sink: DownloadFailureSink = FileDownloader.sink();
    await this.writer.writeAll(
      temp,
      this.guardedChunks(digesting.stream, sink),
    );
    const failed: FsError | undefined = sink.value();
    if (typeof failed !== 'undefined') {
      throw failed;
    }
    const digests: CurlBodyDigests = digesting.digests();
    await this.runtime.fs.rename(temp, request.full);
    return {
      bytes: digesting.bytes(),
      ...digests,
    };
  }
}
