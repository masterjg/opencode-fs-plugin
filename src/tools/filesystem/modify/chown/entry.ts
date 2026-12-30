/**
 * One filesystem entry selected for chown.
 */
export interface Entry {
  readonly directory: boolean;
  readonly full: string;
  readonly outside: boolean;
  readonly requested: string;
}
