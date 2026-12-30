/**
 * Handles the coded error operation.
 *
 * @param code The code input.
 * @param message The message input.
 * @returns The resulting value.
 */
const codedError = (code: string, message: string): Error => Object.assign(
  new Error(message),
  { code },
);

/**
 * Handles the failing fs operation.
 *
 * @param code The code input.
 * @param message The message input.
 * @returns The resulting value.
 */
const failingFs = (code: string, message: string): () => Promise<never> => async (): Promise<never> => {
  await Promise.resolve();
  throw codedError(code, message);
};

/**
 * Shared coded error and rejecting filesystem fixture helpers.
 */
export const errorSupport = {
  codedError,
  failingFs,
};
