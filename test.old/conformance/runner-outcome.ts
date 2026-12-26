import type {
  ConformanceCase,
  ConformanceExpect,
  ConformanceResult,
} from './types.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorText } from './harness-values.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';

type Expectation = DeepReadonly<ConformanceExpect>;
type Result = DeepReadonly<ConformanceResult>;

/** Runs an action, prefixing any thrown failure with a label and preserving its cause. */
export const annotated = async <T>(label: string, action: () => Promise<T>): Promise<T> => {
  try {
    const value: T = await action();
    return value;
  } catch (error: unknown) {
    throw new Error(`${label}: ${errorText(error)}`, { cause: error });
  }
};

const maybe = <T>(value: T | undefined, check: (present: T) => void): void => {
  if (value !== NO_VALUE) {
    check(value);
  }
};

/** Applies each successful-expectation assertion that the case declares. */
const assertSuccess = function assertSuccess(expected: Expectation, result: Result): void {
  maybe(expected.contentEquals, (value: string): void => {
    expect(result.content).toBe(value);
  });
  maybe(expected.contentContains, (value: string): void => {
    expect(result.content).toContain(value);
  });
  maybe(expected.contentMatches, (value: DeepReadonly<RegExp>): void => {
    expect(result.content).toMatch(value);
  });
  maybe(expected.code, (code: string): void => {
    expect(result.metadata.code).toBe(code);
  });
  maybe(expected.blocked, (blocked: boolean): void => {
    expect(result.metadata.blocked === true || result.content.startsWith('BLOCKED:')).toBe(blocked);
  });
  maybe(expected.metadata, (metadata: Readonly<Record<string, unknown>>): void => {
    expect(result.metadata).toMatchObject(metadata);
  });
};

/** Verifies rejection details and rejects undeclared rejections. */
const assertFailure = function assertFailure(
  expected: Expectation,
  result: Result,
  label: string,
  denied: boolean,
  rejected: boolean,
): void {
  maybe(expected.errorContains, (message: string): void => {
    expect(errorText(result.outcome.failure.error)).toContain(message);
  });
  if (!denied && !rejected) {
    throw new Error(`${label}: unexpected rejection`, { cause: result.outcome.failure.error });
  }
};

interface RequestAudit {
  readonly item: DeepReadonly<ConformanceCase>;
  readonly result: Result;
}

/** Asserts the recorded permission requests match the case expectations. */
export const assertRequests = function assertRequests({ item, result }: RequestAudit): void {
  for (const request of item.expect?.requests ?? []) {
    const match: Record<string, unknown> = { action: request.action };
    maybe(request.resources, (resources: readonly string[]): void => {
      match.resources = resources;
    });
    const available: readonly unknown[] = result.outcome.failure.requests;
    expect(available).toEqual(expect.arrayContaining([expect.objectContaining(match)]));
  }
};

interface OutcomeInput {
  readonly item: DeepReadonly<ConformanceCase>;
  readonly label: string;
  readonly result: Result;
}

/** Compares the normalized outcome to the declared expectations. */
export const assertOutcome = async ({
  item,
  label,
  result,
}: OutcomeInput): Promise<void> => {
  await Promise.resolve();
  const expected: Expectation = item.expect ?? {};
  const denied: boolean = item.deny ?? false;
  const rejected: boolean = expected.rejected ?? false;
  if (denied || rejected) {
    expect(result.outcome.rejected).toBe(true);
  }
  if (result.outcome.rejected) {
    assertFailure(
      expected,
      result,
      label,
      denied,
      rejected,
    );
    return;
  }
  assertSuccess(expected, result);
};
