/**
 * Planned cp destination classification and target paths.
 */
export interface Destination {
  readonly directory: boolean;
  readonly full: string;
  readonly multiple: boolean;
  readonly noClobber: boolean;
  readonly unfollowed: string;
}
