import type { Limiter as CopyLimiter } from '@/core/fs/copy/policy/limiter.js';
import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Stats } from 'node:fs';

/**
 * Optional lstat reader that runs each lookup through a copy limiter.
 */
export class LimitedOptionalLstatReader {
  private readonly metadata: Ro<FileMetadataReader>;

  /**
   * Creates the limited optional lstat reader instance.
   *
   * @param metadata The metadata input.
   */
  public constructor(metadata: Ro<FileMetadataReader>) {
    this.metadata = metadata;
  }

  /**
   * Reads the configured value.
   *
   * @param dest The dest input.
   * @param limit The limit input.
   * @returns The resulting value.
   */
  public async read(dest: string, limit: Ro<CopyLimiter>): Promise<Stats | undefined> {
    return await limit.run(
      async (): Promise<Stats | undefined> => await this.metadata.optionalLstat(dest),
    );
  }
}
