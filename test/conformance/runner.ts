import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type {
  ConformanceCase,
  ConformanceExpect,
  ConformanceManifest,
  ConformanceResult,
  FileExpectation,
} from './types.js';
import { type ConformanceSession, createSession } from './harness.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import { CHECKS } from './checks.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { errorText } from './harness-values.js';
import { magic0o1000 } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Stats } from 'node:fs';

/** Reads stats, treating an expected-missing path as absent. */
const lstatOptional = async (
  full: string,
  expected: boolean,
  label: string,
  filePath: string,
): Promise<Stats | undefined> =>
  await fs.lstat(full).catch((error: unknown): Stats | undefined => {
    if (!expected) {
      return NO_VALUE;
    }
    throw new Error(`${label}: missing ${filePath}`, { cause: error });
  });

/** Runs an action, prefixing any thrown failure with a label and preserving its cause. */
const annotated = async <T>(label: string, action: () => Promise<T>): Promise<T> => {
  try {
    return await action();
  } catch (error: unknown) {
    throw new Error(`${label}: ${errorText(error)}`, { cause: error });
  }
};

/** Checks the expected directory marker and mode bits for one file. */
const assertMetadata = ({
  file,
  stats,
}: Readonly<{ file: DeepReadonly<FileExpectation>; stats: DeepReadonly<Stats> }>): void => {
  if (file.directory !== NO_VALUE) {
    expect(stats.isDirectory()).toBe(file.directory);
  }
  if (file.mode !== NO_VALUE) {
    expect(stats.mode % magic0o1000).toBe(file.mode);
  }
};

/** Checks symlink target and stored file content. */
const assertContent = async (file: DeepReadonly<FileExpectation>, full: string): Promise<void> => {
  if (file.symlink !== NO_VALUE) {
    expect(await fs.readlink(full)).toBe(file.symlink);
  }
  if (file.content !== NO_VALUE) {
    expect(await fs.readFile(full, 'utf8')).toBe(file.content);
  }
};

const maybe = <T>(value: T | undefined, check: (present: T) => void): void => {
  if (value !== NO_VALUE) {
    check(value);
  }
};

/** Applies each successful-expectation assertion that the case declares. */
const assertSuccess = (expected: DeepReadonly<ConformanceExpect>, result: DeepReadonly<ConformanceResult>): void => {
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
const assertFailure = (
  expected: DeepReadonly<ConformanceExpect>,
  result: DeepReadonly<ConformanceResult>,
  label: string,
  denied: boolean,
  rejected: boolean,
): void => {
  maybe(expected.errorContains, (message: string): void => {
    expect(errorText(result.outcome.failure.error)).toContain(message);
  });
  if (!denied && !rejected) {
    throw new Error(`${label}: unexpected rejection`, { cause: result.outcome.failure.error });
  }
};

interface RequestAudit {
  readonly item: DeepReadonly<ConformanceCase>;
  readonly result: DeepReadonly<ConformanceResult>;
}

const assertRequests = ({ item, result }: RequestAudit): void => {
  for (const request of item.expect?.requests ?? []) {
    const match: Record<string, unknown> = { action: request.action };
    maybe(request.resources, (resources: readonly string[]): void => {
      match.resources = resources;
    });
    expect(result.outcome.failure.requests).toEqual(expect.arrayContaining([expect.objectContaining(match)]));
  }
};

/** Compares the normalized outcome to the declared expectations. */
const assertOutcome = async (
  item: DeepReadonly<ConformanceCase>,
  result: DeepReadonly<ConformanceResult>,
  label: string,
): Promise<void> => {
  await Promise.resolve();
  const expected: DeepReadonly<ConformanceExpect> = item.expect ?? {};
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

/** Checks one expected file artifact beneath the session root. */
const checkFile = async (file: FileExpectation, root: string, label: string): Promise<void> => {
  const full: string = path.join(root, file.path);
  const expected: boolean = file.exists ?? true;
  const stats: Stats | undefined = await lstatOptional(
    full,
    expected,
    label,
    file.path,
  );
  if (stats === NO_VALUE) {
    return;
  }
  if (!expected) {
    throw new Error(`${label}: unexpected ${file.path}`);
  }
  assertMetadata({ file, stats });
  await assertContent(file, full);
};

const assertFiles = async function assertFiles(
  item: DeepReadonly<ConformanceCase>,
  session: DeepReadonly<ConformanceSession>,
): Promise<void> {
  await eachSequential(item.expect?.files ?? [], async (file): Promise<void> => {
    await checkFile(
      file,
      session.root,
      item.name,
    );
  });
};

/** Executes one conformance case and applies all of its expectations. */
const runOne = async (
  item: DeepReadonly<ConformanceCase>,
  session: DeepReadonly<ConformanceSession>,
): Promise<void> => {
  const result: ConformanceResult = await session.run(item);
  await assertOutcome(
    item,
    result,
    item.name,
  );
  assertRequests({ item, result });
  await assertFiles(item, session);
  if (item.check !== NO_VALUE) {
    const check = CHECKS[item.check];
    if (check === NO_VALUE) {
      throw new Error(`unknown conformance check: ${item.check}`);
    }
    await check(
      result,
      { root: session.root },
      item.input,
    );
  }
};

interface MatrixRequest {
  readonly manifest: ConformanceManifest;
  readonly matrix: Readonly<{ cases: readonly ConformanceCase[]; name: string }>;
  readonly session: ConformanceSession;
}

/** Runs each case of one conformance matrix in order. */
const runMatrix = async function runMatrix(request: DeepReadonly<MatrixRequest>): Promise<void> {
  await eachSequential(request.matrix.cases, async (item: DeepReadonly<ConformanceCase>): Promise<void> => {
    await annotated(
      `${request.manifest.tool} / ${request.matrix.name} / ${item.name}`,
      async () => await runOne(item, request.session),
    );
  });
};

type SessionRequest = {
  readonly action: (session: DeepReadonly<ConformanceSession>) => Promise<void>;
  readonly label: string;
} & Readonly<{ manifest: ConformanceManifest }>;

/** Creates a session, runs the requested body, and always cleans up. */
const withSession = async ({
  action,
  label,
  manifest,
}: DeepReadonly<SessionRequest>): Promise<void> => {
  const started: ConformanceSession = await createSession(manifest);
  try {
    await annotated(label, async () => await action(started));
  } finally {
    await started.cleanup();
  }
};

/**
 * Registers all explicit cases and matrices of one manifest.
 *
 * @param manifest - Tool manifest.
 */
export const defineConformance = (manifest: DeepReadonly<ConformanceManifest>): void => {
  describe(`plugin conformance: ${manifest.tool}`, (): void => {
    for (const item of manifest.cases) {
      it(
        item.name,
        async (): Promise<void> =>
          await withSession({
            action: async (session: DeepReadonly<ConformanceSession>): Promise<void> => await runOne(item, session),
            label: item.name,
            manifest,
          }),
      );
    }
    for (const matrix of manifest.matrices ?? []) {
      it(
        matrix.name,
        async (): Promise<void> =>
          await withSession({
            action: async (session: DeepReadonly<ConformanceSession>): Promise<void> =>
              await annotated(
                matrix.name,
                async () =>
                  await runMatrix({
                    manifest,
                    matrix,
                    session,
                  }),
              ),
            label: matrix.name,
            manifest,
          }),
      );
    }
  });
};
