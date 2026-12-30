/**
 * Stable error codes used across filesystem and tool failures.
 */
export type FsErrorCode =
  | 'access'
  | 'archive'
  | 'busy'
  | 'checksum'
  | 'cross-device'
  | 'empty'
  | 'exists'
  | 'interrupted'
  | 'invalid'
  | 'io'
  | 'not-directory'
  | 'not-empty'
  | 'not-file'
  | 'not-found'
  | 'outside'
  | 'unsupported';
