import type { Buf } from '@/core/readonly/buf.js';
import { ByteUnits } from '@/core/byte-units.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FileHandle } from 'node:fs/promises';
import type { FileType } from '@/core/fs/file-type.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import { MagicFileMatcher } from '@/tools/filesystem/inspect/file/magic-file-matcher.js';
import { MagicFileTypeDetector } from '@/core/fs/magic-file-type-detector.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { TarFileMatcher } from '@/tools/filesystem/inspect/file/tar-file-matcher.js';

const OPEN_READ = 'r';

/**
 * Reads a leading sample from a file and classifies its content type.
 */
export class DetectFileType {
  private readonly bufferSize: number = ByteUnits.bytesPerKibibyte;

  private readonly calls: Ro<FsCallRunner>;

  private readonly detector: MagicFileTypeDetector;

  private readonly magic: MagicFileMatcher;

  private readonly runtime: Ro<Runtime>;

  private readonly tar: TarFileMatcher;

  /**
   * Creates the detect file type instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    this.runtime = runtime;
    this.detector = new MagicFileTypeDetector();
    this.calls = new ErrorMappingFsCallRunner(errors);
    this.magic = new MagicFileMatcher(this.detector);
    this.tar = new TarFileMatcher(this.detector);
  }

  /**
   * Handles the detect operation.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public async detect(full: string): Promise<FileType> {
    const data: Buf = await this.readSample(full);
    return this.classify(data);
  }

  /**
   * Handles the classify operation.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  private classify(data: Buf): FileType {
    const magic: FileType | undefined = this.magic.match(data);
    if (typeof magic !== 'undefined') {
      return magic;
    }
    const tar: FileType | undefined = this.tar.match(data);
    if (typeof tar !== 'undefined') {
      return tar;
    }
    return this.detector.detect(data);
  }

  /**
   * Reads the sample.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  private async readSample(full: string): Promise<Buffer> {
    const handle: FileHandle = await this.calls.run(
      async (): Promise<FileHandle> => await this.runtime.fs.open(full, OPEN_READ),
    );
    try {
      const buffer: Buffer = Buffer.alloc(this.bufferSize);
      const { bytesRead }: { readonly bytesRead: number } = await this.calls.run(
        async (): Promise<{ readonly bytesRead: number }> => await handle.read(buffer),
      );
      return buffer.subarray(SequenceIndexes.first, bytesRead);
    } finally {
      await this.calls.run(async (): Promise<void> => {
        await handle.close();
      });
    }
  }
}
