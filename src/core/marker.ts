export const mk = function mk<const T>(value: T, extra: unknown): T {
  extra satisfies unknown;
  return value;
};
