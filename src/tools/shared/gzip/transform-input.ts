/** Shared input fields for gzip-style transforms. */
export interface TransformInput {
  readonly force?: boolean;
  readonly keep?: boolean;
  readonly paths?: readonly string[];
  readonly stdout?: boolean;
}
