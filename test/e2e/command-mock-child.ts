import { magic0 } from '../magic-numbers.js';

/** Canned child output returned by the mock procage cages. */
export interface ChildOutput {
  exitCode: number;
  signal: null;
  stderr: Buffer;
  stdout: Buffer;
  timedOut: boolean;
}

/** Child hooks exposed by the mock procage cages. */
export interface ChildHandle<TViolation = never> {
  close: () => void;
  kill: () => void;
  output: () => Promise<ChildOutput>;
  violations: () => Promise<TViolation[]>;
}

/**
 * Builds a canned child output with optional exit code and stdout.
 *
 * @param exitCode - Process exit code.
 * @param stdout - Process standard output.
 * @returns The canned output.
 */
export const childOutput = function childOutput(exitCode: number = magic0, stdoutText?: string): ChildOutput {
  return {
    exitCode,
    signal: null,
    stderr: Buffer.alloc(magic0),
    stdout: Buffer.from(stdoutText ?? ''),
    timedOut: false,
  };
};

/**
 * Builds a child handle that delegates close and kill and returns canned output.
 *
 * @param close - Close hook.
 * @param kill - Kill hook.
 * @param output - Canned output factory.
 * @returns The child handle.
 */
export const closedChildHandle = function closedChildHandle(
  close: () => void,
  kill: () => void,
  output: () => ChildOutput,
): ChildHandle {
  return {
    close,
    kill,
    output: async (): Promise<ChildOutput> => {
      await Promise.resolve();
      return output();
    },
    violations: async (): Promise<never[]> => {
      await Promise.resolve();
      return [];
    },
  };
};
