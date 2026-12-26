/** Input accepting either one path or a path list. */
export interface PathInput {
  readonly path?: string;
  readonly paths?: readonly string[];
}
