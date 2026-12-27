/** Formats one cpio numeric field as eight hexadecimal digits. */
export interface CpioFieldFormatting {
  readonly format: (value: number) => string;
}
