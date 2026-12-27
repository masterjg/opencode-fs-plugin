import type * as tar from 'tar-stream';

/** Creates tar headers for stream-created archive entries. */
export interface TarStreamHeaderCreating {
  readonly create: (name: string, size: number) => tar.Header;
}
