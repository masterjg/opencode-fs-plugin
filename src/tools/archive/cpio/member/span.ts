/** Byte offsets and padding for one cpio member payload. */
export interface CpioMemberSpan {
  readonly dataPadding: number;
  readonly dataStart: number;
}
