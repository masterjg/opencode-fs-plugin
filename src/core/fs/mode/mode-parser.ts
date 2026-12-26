/** Parses octal and symbolic mode strings into permission bits. */
export interface ModeParser {
  readonly parse: (
    mode: string,
    base: number,
    isDirectory: boolean,
    umask: number,
  ) => number;
}
