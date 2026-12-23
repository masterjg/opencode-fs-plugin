/**
 * Recursively marks object properties and arrays as readonly.
 *
 * @public
 */
export type DeepReadonly<T> = T extends (...args: readonly never[]) => unknown
  ? T
  : T extends abstract new (...args: readonly never[]) => unknown
    ? T
    : T extends string | number | boolean | bigint | symbol | null | undefined
      ? T
      : T extends object
        ? { readonly [Key in keyof T]: DeepReadonly<T[Key]> }
        : T;

/**
 * Narrows a byte or stream input to a buffer.
 *
 * @param value - Byte buffer or async stream.
 * @returns True when the value is a buffer.
 */
export const isBufferValue = (
  value: DeepReadonly<Buffer | AsyncIterable<Buffer>>,
): value is DeepReadonly<Buffer> => Buffer.isBuffer(value);
