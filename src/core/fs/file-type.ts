/**
 * Human-readable file type identified from content magic bytes.
 */
export interface FileType {
  readonly description: string;
  readonly mime: string;
}
