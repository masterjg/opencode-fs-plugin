/** Input for the findmnt tool. */
export interface FindmntInput {
  readonly fsType?: string;
  readonly noHeader?: boolean;
  readonly paths?: readonly string[];
}
