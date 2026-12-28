import * as path from 'node:path';
import type { CurlBodyDigests } from './curl-body-digests.js';
import type { CurlDigestingStream } from './curl-digesting-stream.js';
import type { CurlDownloaded } from './curl-downloaded.js';
import type { CurlDownloadRequest } from './curl-download-request.js';

import type { CurlResponseBodyReader } from './curl-response-body-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FileStreamWriter } from '@/core/runtime/stream/file-stream-writer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { NormalizingErrorMapper } from '@/core/execution/normalizing-error-mapper.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { SIX } from '@/core/support/numbers/six.js';

interface DownloadFailureSink {
  readonly fail: (error: Ro<FsError>) => void;
  readonly value: () => FsError | undefined;
}

/** Downloads response bodies through a temp file and atomic rename. */
export class CurlFileDownloader extends RuntimeService {
  private readonly bodyReader: CurlResponseBodyReader;

  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly mapper: Ro<NormalizingErrorMapper> = new NormalizingErrorMapper(this.errors);

  private readonly writer: FileStreamWriter;

  public constructor(runtime: Ro<Runtime>, bodyReader: CurlResponseBodyReader) {
    super(runtime);
    this.bodyReader = bodyReader;
    this.writer = new FileStreamWriter(runtime, this.errors);
  }

  private static sink(): DownloadFailureSink {
    let failure: FsError | undefined = NO_VALUE;
    return {
      fail: (error: Ro<FsError>): void => {
        failure = error;
      },
      value: (): FsError | undefined => failure,
    };
  }

  public async download(request: Ro<CurlDownloadRequest>): Promise<CurlDownloaded> {
    const temp: string = this.tempPath(request.full);
    try {
      return await this.writeDownload(request, temp);
    } catch (error: unknown) {
      await this.cleanup(temp);
      if (error instanceof FsError) {
        throw error;
      }
      throw this.errors.from(error);
    }
  }

  private async cleanup(temp: string): Promise<void> {
    await this.runtime.fs.rm(temp, { force: true }).catch((): undefined => NO_VALUE);
  }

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

  private tempPath(full: string): string {
    const directory: string = path.dirname(full);
    const name: string = `.${path.basename(full)}.${this.runtime.randomBytes(SIX).toString('hex')}.part`;
    return path.join(directory, name);
  }

  private async writeDownload(request: Ro<CurlDownloadRequest>, temp: string): Promise<CurlDownloaded> {
    const digesting: CurlDigestingStream = this.bodyReader.digestStream({
      checksum: request.checksum,
      errors: request.errors,
      maxBytes: request.maxBytes,
      response: request.response,
    });
    const sink: DownloadFailureSink = CurlFileDownloader.sink();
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
