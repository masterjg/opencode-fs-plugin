/** SHA-256 and optional requested-algorithm checksum digests. */
export interface CurlBodyDigests {
  readonly checksum: string | undefined;
  readonly sha256: string;
}
