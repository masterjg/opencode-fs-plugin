/** Wraps a host permission failure so it can be rethrown unchanged. */
export interface CurlPermissionDenial {
  readonly original: unknown;
}
