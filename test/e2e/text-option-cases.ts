/** Shared uniq repeated-lines fixture row. */
export const UNIQ_REPEATED_CASE = {
  expect: { stdin: 'a\na\nb\n', stdoutEquals: 'a\n' },
  input: { repeated: true },
  tool: 'uniq',
};

/** Shared pipe missing-input fixture row. */
export const PIPE_MISSING_INPUT_CASE = {
  expect: 'invalid',
  input: { stages: [{ args: { pattern: 'x' }, tool: 'grep' }] },
  tool: 'pipe',
};
