/** Metadata and payload of one stored archive member. */
export interface ArchiveMember {
  readonly data: Buffer;
  readonly gid: number;
  readonly mode: number;
  readonly mtime: number;
  readonly name: string;
  readonly uid: number;
}
