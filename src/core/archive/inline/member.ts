/**
 * Resolved name and bytes for one inline or stdin archive member.
 */
export interface Member {
  readonly data: Buffer;
  readonly name: string;
}
