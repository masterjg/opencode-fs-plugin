import { mv } from '../magic-numbers.js';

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

/** Callbacks and output factory for one canned child handle. */
export interface ChildHandleParts<TViolation> {
  readonly close: () => void;
  readonly kill: () => void;
  readonly output: () => ChildOutput | Promise<ChildOutput>;
  readonly violations?: () => Promise<TViolation[]>;
}

/** Builds a canned child output with optional exit code and stdout. */
export const childOutput = function childOutput(exitCode: number = mv('magic0'), stdoutText?: string): ChildOutput {
  return {
    ...{ exitCode, signal: null },
    ...{ stderr: Buffer.alloc(mv('magic0')), stdout: Buffer.from(stdoutText ?? '') },
    ...{ timedOut: false },
  };
};

/** Builds a child handle that delegates close and kill and returns canned output. */
export const closedChildHandle = function closedChildHandle<TViolation = never>(
  parts: Readonly<ChildHandleParts<TViolation>>,
): ChildHandle<TViolation> {
  return {
    close: parts.close,
    kill: parts.kill,
    output: async (): Promise<ChildOutput> => {
      await Promise.resolve();
      return await parts.output();
    },
    violations: parts.violations ?? (async (): Promise<TViolation[]> => {
      await Promise.resolve();
      return [];
    }),
  };
};

/** Records one counted child operation. */
export type ChildCounter = 'closed' | 'kill';

/** Builds a child handle that reports close and kill calls to an incrementer. */
export const counterChildHandle = function counterChildHandle<TViolation = never>(
  increment: (field: ChildCounter) => void,
  output: () => ChildOutput | Promise<ChildOutput>,
  violations?: () => Promise<TViolation[]>,
): ChildHandle<TViolation> {
  return closedChildHandle({
    close: (): void => {
      increment('closed');
    },
    kill: (): void => {
      increment('kill');
    },
    output,
    ...typeof violations === 'function' ? { violations } : {},
  });
};
