/**
 * One decoded line chunk from a byte stream.
 */
export interface TextLineChunk {
  readonly newline: boolean;
  readonly text: string;
}
