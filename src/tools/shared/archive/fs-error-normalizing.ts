/** Runs an async operation and maps thrown failures to stable Errors. */
export interface FsErrorNormalizing {
  readonly run: <T>(operation: () => Promise<T>) => Promise<T>;
}
