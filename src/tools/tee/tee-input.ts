/** Input for the tee tool. */
export interface TeeInput {
  readonly append?: boolean;
  readonly content?: string;
  readonly path?: string;
  readonly paths?: string[];
}
