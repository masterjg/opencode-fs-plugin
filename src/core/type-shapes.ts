type R<T> = Readonly<T> & T;
type B<T, U> = Extract<T, U> | T & U;
export type { B, R };
