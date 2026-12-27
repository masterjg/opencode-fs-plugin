/** Resolves an archive member name into a safe relative filesystem path. */
export interface MemberPathResolving {
  readonly resolve: (name: string, strip?: number) => string | undefined;
}
