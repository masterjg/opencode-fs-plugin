/**
 * Resolved env-file path with its configuration index used in error labels.
 */
export interface Source {
  readonly index: number;
  readonly path: string;
}
