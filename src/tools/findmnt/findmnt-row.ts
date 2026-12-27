/** Parsed mount entry used to build findmnt rows. */
export interface FindmntRow {
  readonly fsType: string;
  readonly options: string;
  readonly source: string;
  readonly target: string;
}
