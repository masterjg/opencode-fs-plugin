/**
 * Mount point result paired with its requested path.
 */
export interface Status {
  readonly mounted: boolean;
  readonly requested: string;
}
