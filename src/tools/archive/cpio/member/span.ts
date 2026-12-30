/**
 * Byte offsets and padding for one cpio member payload.
 */
export interface Span {
  readonly dataPadding: number;
  readonly dataStart: number;
}
