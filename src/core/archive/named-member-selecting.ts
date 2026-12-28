/** Selects named archive members from a full member list. */
export interface NamedMemberSelecting {
  readonly select: <T extends { readonly name: string }>(
    all: readonly T[],
    members: readonly string[] | undefined,
  ) => T[];
}
