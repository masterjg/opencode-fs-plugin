/**
 * Resolves POSIX user and group names and numeric ids.
 */
export interface FileIdentityResolver {
  readonly lookupGroup: (gid: number) => Promise<string>;
  readonly lookupUser: (uid: number) => Promise<string>;
  readonly resolveGid: (value: string) => Promise<number>;
  readonly resolveUid: (value: string) => Promise<number>;
}
