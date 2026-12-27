const codedError = (code: string, message: string): Error => Object.assign(
  new Error(message),
  { code },
);

const failingFs = (code: string, message: string): () => Promise<never> => async (): Promise<never> => {
  await Promise.resolve();
  throw codedError(code, message);
};

/** Shared coded error and rejecting filesystem fixture helpers. */
export const errorSupport = {
  codedError,
  failingFs,
};
