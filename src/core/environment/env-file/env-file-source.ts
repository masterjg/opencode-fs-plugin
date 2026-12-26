/** Resolved env-file path with its configuration index used in error labels. */
export interface EnvFileSource {
  readonly index: number;
  readonly path: string;
}
