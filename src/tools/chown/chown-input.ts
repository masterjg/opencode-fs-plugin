/** Input for the `chown` tool. */
export interface ChownInput {
  readonly gid?: number;
  readonly group?: string;
  readonly noDereference?: boolean;
  readonly paths: readonly string[];
  readonly recursive?: boolean;
  readonly uid?: number;
  readonly user?: string;
}
