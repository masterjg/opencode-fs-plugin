/**
 * Parsed 60-byte Unix ar member header fields.
 */
export interface Header {
  readonly gid: number;
  readonly mode: number;
  readonly mtime: number;
  readonly name: string;
  readonly size: number;
  readonly uid: number;
}
