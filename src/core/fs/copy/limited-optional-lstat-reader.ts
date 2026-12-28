import type { CopyLimiter } from './copy-limiter.js';
import type { FileMetadataReader } from '../paths/file-metadata-reader.js';
import type { OptionalLstatReader } from './optional-lstat-reader.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Optional lstat reader that runs each lookup through a copy limiter. */
export class LimitedOptionalLstatReader implements OptionalLstatReader {
  private readonly metadata: Ro<FileMetadataReader>;

  public constructor(metadata: Ro<FileMetadataReader>) {
    this.metadata = metadata;
  }

  public async read(dest: string, limit: Ro<CopyLimiter>): Promise<Stats | undefined> {
    return await limit.run(
      async (): Promise<Stats | undefined> => await this.metadata.optionalLstat(dest),
    );
  }
}
