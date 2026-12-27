/** One filesystem entry selected for chown. */
export interface ChownEntry {
  readonly directory: boolean;
  readonly full: string;
  readonly outside: boolean;
  readonly requested: string;
}
