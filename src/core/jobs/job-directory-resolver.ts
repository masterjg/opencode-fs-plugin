/** Resolves the directory where background job status files are stored. */
export interface JobDirectoryResolver {
  readonly resolve: (configured?: string) => string;
}
