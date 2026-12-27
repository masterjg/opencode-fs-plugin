/** Truncates UTF-8 text without splitting a multibyte code point. */
export interface Utf8Truncator {
  readonly truncate: (text: string, maxBytes: number) => string;
}
