/**
 * Stat predicates describing a filesystem entry type.
 */
export interface FileTypeStats {
  readonly isBlockDevice: () => boolean;
  readonly isCharacterDevice: () => boolean;
  readonly isDirectory: () => boolean;
  readonly isFIFO: () => boolean;
  readonly isFile: () => boolean;
  readonly isSocket: () => boolean;
  readonly isSymbolicLink: () => boolean;
}
