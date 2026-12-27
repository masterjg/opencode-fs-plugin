/** Validates and prepares a job status directory without following symlinks. */
export interface JobDirectoryPreparer {
  readonly prepare: (directory: string) => Promise<void>;
}
