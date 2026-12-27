/** Input for the mountpoint tool. */
export interface MountpointInput {
  readonly paths: readonly string[];
  readonly quiet?: boolean;
}
