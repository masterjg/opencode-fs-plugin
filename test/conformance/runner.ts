import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { ConformanceCase, ConformanceExpect, ConformanceManifest, ConformanceResult, FileExpectation } from "./types.js";
import { type ConformanceSession, createSession } from "./harness.js";
import { describe, expect, it } from "vitest";
import { CHECKS } from "./checks.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { eachSequential } from "../../src/core/sequential.js";
import { errorText } from "./harness-values.js";
import { magic0o1000 } from "../magic-numbers.js";
import { NO_VALUE } from "../../src/core/absent.js";
import type { Stats } from "node:fs";

/**
 * Reads path stats, treating an expected-missing file as absent.
 *
 * @param full - Absolute path.
 * @param expected - Whether the file should exist.
 * @param label - Case label.
 * @param filePath - Relative path for errors.
 * @returns Stats, or undefined when an expected-missing path is absent.
 */
const lstatOptional = ((async function lstatOptional(full: (string), expected: (boolean), label: (string), filePath: (string)): Promise<Stats | undefined> {
  return await fs.lstat(full).catch((error: (unknown)) : Stats | undefined => {
    if (!expected) {return NO_VALUE;}
    throw new Error(`${label}: missing ${filePath}`, { cause: error });
  });
}));

/**
 * Asserts directory and mode metadata.
 *
 * @param file - Expected file state.
 * @param stats - Observed stats.
 */
const assertMetadata = ((function assertMetadata(file: (DeepReadonly<FileExpectation>), stats: (DeepReadonly<Stats>)): void {
  if (file.directory !== NO_VALUE) {expect(stats.isDirectory()).toBe(file.directory);}
  if (file.mode !== NO_VALUE) {expect(stats.mode % magic0o1000).toBe(file.mode);}
}));

/**
 * Asserts symlink target and file content.
 *
 * @param file - Expected file state.
 * @param full - Absolute path.
 * @returns Resolves once content is checked.
 */
const assertContent = ((async function assertContent(file: (DeepReadonly<FileExpectation>), full: (string)): Promise<void> {
  if (file.symlink !== NO_VALUE) {expect(await fs.readlink(full)).toBe(file.symlink);}
  if (file.content !== NO_VALUE) {expect(await fs.readFile(full, "utf8")).toBe(file.content);}
}));

/**
 * Invokes an assertion only when its expected value is present.
 *
 * @param value - Expected value.
 * @param check - Assertion callback.
 */
const maybe = ((function maybe<T>(value: (T | undefined), check: ((present: (T)) => void)): void {
  if (value !== NO_VALUE) {check(value);}
}));

/**
 * Asserts successful expected values on a result.
 *
 * @param expected - Expected assertions.
 * @param result - Normalized result.
 */
const assertSuccess = ((function assertSuccess(expected: (DeepReadonly<ConformanceExpect>), result: (DeepReadonly<ConformanceResult>)): void {
  maybe(expected.contentEquals, (value: (string)) : void => { expect(result.content).toBe(value); });
  maybe(expected.contentContains, (value: (string)) : void => { expect(result.content).toContain(value); });
  maybe(expected.contentMatches, (value: (DeepReadonly<RegExp>)) : void => { expect(result.content).toMatch(value); });
  maybe(expected.code, (code: (string)) : void => { expect(result.metadata.code).toBe(code); });
  maybe(expected.blocked, (blocked: (boolean)) : void => { expect(result.metadata.blocked === true || result.content.startsWith("BLOCKED:")).toBe(blocked); });
  maybe(expected.metadata, (metadata: (Readonly<Record<string, unknown>>)) : void => { expect(result.metadata).toMatchObject(metadata); });
}));

/**
 * Asserts rejection details and catches unexpected rejections.
 *
 * @param expected - Expected assertions.
 * @param result - Normalized result.
 * @param label - Case label.
 * @param denied - Whether denial was declared.
 * @param rejected - Whether rejection was declared.
 */
const assertFailure = ((function assertFailure(expected: (DeepReadonly<ConformanceExpect>), result: (DeepReadonly<ConformanceResult>), label: (string), denied: (boolean), rejected: (boolean)): void {
  maybe(expected.errorContains, (message: (string)) : void => { expect(errorText(result.outcome.failure.error)).toContain(message); });
  if (!denied && !rejected) {throw new Error(`${label}: unexpected rejection`, { cause: result.outcome.failure.error });}
}));

const RUN = <const>{
  async artifacts(item: (DeepReadonly<ConformanceCase>), session: (DeepReadonly<ConformanceSession>), result: (DeepReadonly<ConformanceResult>)): Promise<void> {
    for (const request of item.expect?.requests ?? []) {
      const match: Record<string, unknown> = { action: request.action };
      maybe(request.resources, (resources: (readonly string[])) : void => { match.resources = resources; });
      expect(result.outcome.failure.requests).toEqual(expect.arrayContaining([expect.objectContaining(match)]));
    }
    await eachSequential(item.expect?.files ?? [], async (file): Promise<void> => {await RUN.file(file, session.root, item.name);});
  },

  async file(file: (FileExpectation), root: (string), label: (string)): Promise<void> {
    const full: string = path.join(root, file.path);
    const expected: boolean = file.exists ?? true;
    const stats: Stats | undefined = await lstatOptional(full, expected, label, file.path);
    if (stats === NO_VALUE) {return;}
    if (!expected) {throw new Error(`${label}: unexpected ${file.path}`);}
    assertMetadata(file, stats);
    await assertContent(file, full);
  },

  async matrix(request: (DeepReadonly<Readonly<{ manifest: ConformanceManifest; matrix: Readonly<{ cases: readonly ConformanceCase[]; name: string }>; session: ConformanceSession }>>)): Promise<void> {
    await eachSequential(request.matrix.cases, async (item: (DeepReadonly<ConformanceCase>)): Promise<void> => {
      await RUN.one({ item, session: request.session }).catch((error: (unknown)) : never => {
        const message: string = errorText(error);
        throw new Error(`${request.manifest.tool} / ${request.matrix.name} / ${item.name}: ${message}`, { cause: error });
      });
    });
  },

  async one({ session, item }: (DeepReadonly<Readonly<{ item: ConformanceCase; session: ConformanceSession; }>>)): Promise<void> {
    const result: ConformanceResult = await session.run(item);
    await RUN.outcome(item, result, item.name);
    await RUN.artifacts(item, session, result);
    if (item.check !== NO_VALUE) {
      const check = CHECKS[item.check];
      if (check === NO_VALUE) {throw new Error(`unknown conformance check: ${item.check}`);}
      await check(result, { root: session.root }, item.input);
    }
  },

  async outcome(item: (DeepReadonly<ConformanceCase>), result: (DeepReadonly<ConformanceResult>), label: (string)): Promise<void> { await Promise.resolve();
    const expected: DeepReadonly<ConformanceExpect> = item.expect ?? {};
    const denied: boolean = item.deny ?? false;
    const rejected: boolean = expected.rejected ?? false;
    if (denied || rejected) {expect(result.outcome.rejected).toBe(true);}
    if (result.outcome.rejected) {
      assertFailure(expected, result, label, denied, rejected);
      return;
    }
    assertSuccess(expected, result);
  },

  async session(request: (DeepReadonly<Readonly<{ action: (session: (DeepReadonly<ConformanceSession>)) => Promise<void>; label: string; manifest: ConformanceManifest; }>>)): Promise<void> {
    const started: ConformanceSession = await createSession(request.manifest);
    try {
      await request.action(started).catch((error: (unknown)) : never => {
        const message: string = errorText(error);
        throw new Error(`${request.label}: ${message}`, { cause: error });
      });
    } finally {
      await started.cleanup();
    }
  },
};

/**
 * Registers all explicit cases and matrices of one manifest.
 *
 * @param manifest - Tool manifest.
 */
export const defineConformance = ((function defineConformance(manifest: (DeepReadonly<ConformanceManifest>)): void {
  describe(`plugin conformance: ${manifest.tool}`, () : void => {
    for (const item of manifest.cases) {
      it(item.name, async () : Promise<void> => await RUN.session({ action: async (session: (DeepReadonly<ConformanceSession>)) : Promise<void> => await RUN.one({ item, session }), label: item.name, manifest }));
    }
    for (const matrix of manifest.matrices ?? []) {
      it(matrix.name, async () : Promise<void> => await RUN.session({ action: async (session: (DeepReadonly<ConformanceSession>)) : Promise<void> => await RUN.matrix({ manifest, matrix, session }), label: matrix.name, manifest }));
    }
  });
}));
