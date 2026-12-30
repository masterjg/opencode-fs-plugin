/**
 * Per-call standard input and pipeline flags passed to a tool.
 */
export interface IO {
  readonly piped?: boolean;
  readonly stdin?: AsyncIterable<Buffer>;
}
