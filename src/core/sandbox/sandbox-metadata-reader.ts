/** Executes metadata operations and maps failures into stable FsError values. */
export interface SandboxMetadataReader {
  readonly read: <T>(
    call: (target: string) => Promise<T>,
    full: string,
    label: string,
  ) => Promise<T>;
}
