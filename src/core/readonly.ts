export type DeepReadonly<T> = T extends (...args: readonly never[]) => unknown
  ? T
  : T extends abstract new (...args: readonly never[]) => unknown
    ? T
    : T extends string | number | boolean | bigint | symbol | null | undefined
      ? T
      : T extends object
        ? { readonly [Key in keyof T]: DeepReadonly<T[Key]> }
        : T;
export const isBufferValue = (
  value: DeepReadonly<Buffer | AsyncIterable<Buffer>>,
): value is DeepReadonly<Buffer> => Buffer.isBuffer(value);
export type Ro<T> = DeepReadonly<T>;
export type Buf = Ro<Buffer>;
