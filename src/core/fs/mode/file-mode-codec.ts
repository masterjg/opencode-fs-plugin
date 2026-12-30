/**
 * Parses, formats, and safely transforms filesystem permission modes.
 */
export interface FileModeCodec {
  readonly format: (mode: number) => string;
  readonly formatOctal: (mode: number) => string;
  readonly parse: (
    mode: string,
    base: number,
    isDirectory: boolean,
    umask?: number,
  ) => number;
  readonly safeDirectoryMode: (mode: number, umask?: number) => number;
  readonly safeMode: (mode: number, umask?: number) => number;
}
