/** Decodes a supported single-character backslash escape. */
export const decodeCharEscape = function decodeCharEscape(escaped: string): string {
  if (escaped === 'n') {
    return '\n';
  }
  if (escaped === 't') {
    return '\t';
  }
  if (escaped === '\\') {
    return '\\';
  }
  return `\\${escaped}`;
};
