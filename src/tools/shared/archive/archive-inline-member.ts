/** Resolved name and bytes for one inline or stdin archive member. */
export interface ArchiveInlineMember {
  readonly data: Buffer;
  readonly name: string;
}
