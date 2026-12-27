/** Resolves numeric user ids and account names from /etc/passwd. */
export interface UserLookup {
  readonly nameForUid: (uid: number) => Promise<string>;
  readonly uidFor: (value: string) => Promise<number>;
}
