/** Resolves the permission boundary directory for an output path. */
export interface OutputBoundaryResolver {
  readonly resolve: (full: string) => string;
}
