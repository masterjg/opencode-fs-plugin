import type { Limiter as CopyLimiter } from '@/core/fs/copy/policy/limiter.js';
import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';

import type { Ro } from '@/core/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Optional lstat reader that runs each lookup through a copy limiter. */
export class LimitedOptionalLstatReader {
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
