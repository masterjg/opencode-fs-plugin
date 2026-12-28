import type { Buf } from '@/core/support/readonly/buf.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { FileHandle } from 'node:fs/promises';
import type { FileType } from '@/core/fs/file-type.js';
import type { FileTypeDetector } from '@/core/fs/file-type-detector.js';
import type { FsCallRunner } from '@/core/fs/paths/fs-call-runner.js';
import { KIBIBYTE } from '@/core/support/numbers/kibibyte.js';
import { MagicFileMatcher } from './magic-file-matcher.js';
import { MagicFileTypeDetector } from '@/core/fs/magic-file-type-detector.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { TarFileMatcher } from './tar-file-matcher.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const OPEN_READ = 'r';

/** Reads a leading sample from a file and classifies its content type. */
export class DetectFileType {
  private readonly bufferSize: number = KIBIBYTE;

  private readonly calls: Ro<FsCallRunner>;

  private readonly detector: Ro<FileTypeDetector>;

  private readonly magic: MagicFileMatcher;

  private readonly runtime: Ro<Runtime>;

  private readonly tar: TarFileMatcher;

  public constructor(runtime: Ro<Runtime>) {
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    this.runtime = runtime;
    this.detector = new MagicFileTypeDetector();
    this.calls = new ErrorMappingFsCallRunner(errors);
    this.magic = new MagicFileMatcher(this.detector);
    this.tar = new TarFileMatcher(this.detector);
  }

  public async detect(full: string): Promise<FileType> {
    const data: Buf = await this.readSample(full);
    return this.classify(data);
  }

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

  private async readSample(full: string): Promise<Buffer> {
    const handle: FileHandle = await this.calls.run(
      async (): Promise<FileHandle> => await this.runtime.fs.open(full, OPEN_READ),
    );
    try {
      const buffer: Buffer = Buffer.alloc(this.bufferSize);
      const { bytesRead }: { readonly bytesRead: number } = await this.calls.run(
        async (): Promise<{ readonly bytesRead: number }> => await handle.read(buffer),
      );
      return buffer.subarray(ZERO, bytesRead);
    } finally {
      await this.calls.run(async (): Promise<void> => {
        await handle.close();
      });
    }
  }
}
