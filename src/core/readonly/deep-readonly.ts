/**
 * Recursively marks values readonly while preserving callable and constructor types.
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
