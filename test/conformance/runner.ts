import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Stats } from "node:fs";
import { CHECKS } from "./checks.js";
import { createSession, type ConformanceSession } from "./harness.js";
import type { ConformanceCase, ConformanceExpect, ConformanceManifest, ConformanceResult, FileExpectation } from "./types.js";

const RUN = {
  maybe<T>(value: T | undefined, check: (value: T) => void): void {
    if (value !== undefined) check(value);
  },

  async file(file: FileExpectation, root: string, label: string): Promise<void> {
    const full: string = path.join(root, file.path);
    const stats: Stats | undefined = await fs.lstat(full).catch((error: unknown) : undefined => {
      if (file.exists === false) return undefined;
      throw new Error(`${label}: missing ${file.path}`, { cause: error });
    });
    if (stats === undefined) return;
    if (file.exists === false) throw new Error(`${label}: unexpected ${file.path}`);
    if (file.directory !== undefined) expect(stats.isDirectory()).toBe(file.directory);
    if (file.mode !== undefined) expect(stats.mode & 0o777).toBe(file.mode);
    if (file.symlink !== undefined) expect(await fs.readlink(full)).toBe(file.symlink);
    if (file.content !== undefined) expect(await fs.readFile(full, "utf8")).toBe(file.content);
  },

  async outcome(item: ConformanceCase, result: ConformanceResult, label: string): Promise<void> {
    const expected: ConformanceExpect = item.expect ?? {};
    if (item.deny === true || expected.rejected === true) expect(result.outcome.rejected).toBe(true);
    if (!result.outcome.rejected) {
      RUN.maybe(expected.contentEquals, (value: string) : void => { expect(result.content).toBe(value); });
      RUN.maybe(expected.contentContains, (value: string) : void => { expect(result.content).toContain(value); });
      RUN.maybe(expected.contentMatches, (value: RegExp) : void => { expect(result.content).toMatch(value); });
      RUN.maybe(expected.code, (code: string) : void => { expect(result.metadata.code).toBe(code); });
      RUN.maybe(expected.blocked, (blocked: boolean) : void => { expect(result.metadata.blocked === true || result.content.startsWith("BLOCKED:")).toBe(blocked); });
      RUN.maybe(expected.metadata, (metadata: Readonly<Record<string, unknown>>) : void => { expect(result.metadata).toMatchObject(metadata); });
      return;
    }
    RUN.maybe(expected.errorContains, (message: string) : void => { expect(String(result.outcome.failure.error)).toContain(message); });
    if (item.deny !== true && expected.rejected !== true) throw new Error(`${label}: unexpected rejection`, { cause: result.outcome.failure.error });
  },

  async artifacts(item: ConformanceCase, session: ConformanceSession, result: ConformanceResult): Promise<void> {
    for (const request of item.expect?.requests ?? []) {
      const match: Record<string, unknown> = { action: request.action };
      RUN.maybe(request.resources, (resources: readonly string[]) : void => { match.resources = resources; });
      expect(result.outcome.failure.requests).toEqual(expect.arrayContaining([expect.objectContaining(match)]));
    }
    for (const file of item.expect?.files ?? []) await RUN.file(file, session.root, item.name);
  },

  async session({ manifest, label, action }: Readonly<{ manifest: ConformanceManifest; label: string; action: (session: ConformanceSession) => Promise<void> }>): Promise<void> {
    const session: ConformanceSession = await createSession(manifest);
    await action(session).catch((error: unknown) : never => {
      const message: string = error instanceof Error ? error.message : String(error);
      throw new Error(`${label}: ${message}`, { cause: error });
    }).finally(async () : Promise<void> => { await session.cleanup(); });
  },

  async one({ session, item }: Readonly<{ session: ConformanceSession; item: ConformanceCase }>): Promise<void> {
    const result: ConformanceResult = await session.run(item);
    await RUN.outcome(item, result, item.name);
    await RUN.artifacts(item, session, result);
    if (item.check !== undefined) {
      const check = CHECKS[item.check];
      if (check === undefined) throw new Error(`unknown conformance check: ${item.check}`);
      await check(result, { root: session.root }, item.input);
    }
  },
} as const;

/**
 * Registers all explicit cases and matrices of one manifest.
 *
 * @param manifest - Tool manifest.
 */
export function defineConformance(manifest: ConformanceManifest): void {
  describe(`plugin conformance: ${manifest.tool}`, () : void => {
    for (const item of manifest.cases) {
      it(item.name, async () : Promise<void> => RUN.session({ manifest, label: item.name, action: async (session: ConformanceSession) : Promise<void> => RUN.one({ session, item }) }));
    }
    for (const matrix of manifest.matrices ?? []) {
      it(matrix.name, async () : Promise<void> => RUN.session({ manifest, label: matrix.name, action: async (session: ConformanceSession) : Promise<void> => {
        for (const item of matrix.cases) {
          await RUN.one({ session, item }).catch((error: unknown) : never => {
            const message: string = error instanceof Error ? error.message : String(error);
            throw new Error(`${manifest.tool} / ${matrix.name} / ${item.name}: ${message}`, { cause: error });
          });
        }
      } }));
    }
  });
}
