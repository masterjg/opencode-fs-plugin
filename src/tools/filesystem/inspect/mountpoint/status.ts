/** Mount point result paired with its requested path. */
export interface MountpointStatus {
  readonly mounted: boolean;
  readonly requested: string;
}
