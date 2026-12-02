import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { type Sandbox } from "../../src/core/sandbox.js";
import { tailTool } from "../../src/tools/tail.js";
import { makeSandbox, runSpec, type RunSpecResult } from "../helpers.js";

interface Fixture { readonly root: string; readonly sb: Sandbox; }

/** One row of the bounded-follow parity table. */
interface Row {
  readonly kind: "stream" | "guard" | "header"; readonly name: string;
  readonly data?: { readonly file?: string; readonly body?: string; readonly expected?: readonly string[]; readonly seed?: string; readonly mutation?: { readonly delayMs: number; readonly content: string; readonly append: boolean } };
  readonly watch?: Readonly<Record<string, number>>;
}

/**
 * Builds the follow options with their defaults.
 *
 * @param watch - Optional watch settings.
 * @returns Raw follow options.
 */
function watchOptions(watch: Row["watch"]): Record<string, unknown> {
  const settings: Readonly<Record<string, number>> = watch ?? {};
  const maxBytes: number | undefined = settings.maxBytes;
  return {
    timeoutMs: settings.timeoutMs ?? 600,
    intervalMs: settings.intervalMs ?? 50,
    ...(maxBytes === undefined ? {} : { maxBytes }),
  };
}

/**
 * Asserts the streamed output.
 *
 * @param result - Completed run.
 * @param watch - Optional watch settings.
 * @param expected - Substrings that must appear.
 * @returns Nothing.
 */
function assertStream(result: RunSpecResult<unknown>, watch: Row["watch"], expected: readonly string[] | undefined): void {
  const settings: Readonly<Record<string, number>> = watch ?? {};
  const output: string = result.result.stdout.toString();
  for (const text of expected ?? []) expect(output).toContain(text);
  if (settings.belowLength !== undefined) expect(result.result.stdout.length).toBeLessThan(settings.belowLength);
}

/**
 * Runs one seeded-file row.
 *
 * @param fixture - Sandbox fixture.
 * @param row - Table row of kind `stream`.
 * @returns Resolves after the assertions.
 */
async function runStream({ fixture, row }: { readonly fixture: Fixture; readonly row: Row }): Promise<void> {
  const data = row.data ?? {};
  const watch: Readonly<Record<string, number>> = row.watch ?? {};
  const name: string = data.file ?? "";
  const file: string = path.join(fixture.root, name);
  if (data.seed !== undefined) await fs.writeFile(file, data.seed);
  const controller: AbortController = new AbortController();
  const mutation = data.mutation;
  if (mutation !== undefined) {
    setTimeout(() : void => void (mutation.append ? fs.appendFile(file, mutation.content) : fs.writeFile(file, mutation.content)), mutation.delayMs);
  }
  const abortAfterMs: number | undefined = watch.abortAfterMs;
  if (abortAfterMs !== undefined) setTimeout(() : void => controller.abort(), abortAfterMs);
  const result: Awaited<ReturnType<typeof runSpec>> = await runSpec(tailTool, { paths: [name], follow: true, ...watchOptions(watch) }, fixture.sb, { signal: controller.signal });
  assertStream(result, watch, data.expected);
}

/**
 * Runs the follow argument guard row.
 *
 * @param sb - Sandbox for the runs.
 * @returns Resolves after the assertions.
 */
async function runGuard(sb: Sandbox): Promise<void> {
  await expect(runSpec(tailTool, { paths: [], follow: true, timeoutMs: 100 }, sb)).rejects.toMatchObject({ code: "invalid" });
  await expect(runSpec(tailTool, { paths: ["missing.log"] }, sb)).rejects.toMatchObject({ code: "not-found" });
  const controller: AbortController = new AbortController();
  setTimeout(() : void => controller.abort(), 100);
  const before: number = Date.now();
  const aborted: Awaited<ReturnType<typeof runSpec>> = await runSpec(tailTool, { paths: ["missing.log"], follow: true, timeoutMs: 5_000, intervalMs: 50 }, sb, { signal: controller.signal });
  expect(Date.now() - before).toBeLessThan(1_000);
  expect(aborted.result.stdout.length).toBe(0);
}

const ROWS: readonly Row[] = [
  { kind: "stream", name: "returns initial content and appended data", data: { file: "app.log", expected: ["start", "later"], seed: "start\n", mutation: { delayMs: 100, content: "later\n", append: true } } },
  { kind: "stream", name: "starts when the followed file appears", data: { file: "late.log", expected: ["created"], mutation: { delayMs: 100, content: "created\n", append: false } } },
  { kind: "guard", name: "rejects follow without exactly one file and aborts promptly" },
  { kind: "stream", name: "handles truncation and maxBytes", data: { file: "trunc.log", expected: ["new"], seed: "0123456789\n", mutation: { delayMs: 100, content: "new\n", append: false } }, watch: { maxBytes: 3, belowLength: 30 } },
  { kind: "header", name: "supports verbose headers and an already-aborted signal", data: { file: "verbose.log", body: "start\n" } },
  { kind: "stream", name: "stops a long interval when aborted", data: { file: "abort.log", expected: ["start"], seed: "start\n" }, watch: { abortAfterMs: 100, timeoutMs: 5_000, intervalMs: 1_000 } },
];

describe("bounded tail follow", () : void => {
  for (const row of ROWS) {
    it(row.name, async () : Promise<void> => {
      const fixture: Fixture = await makeSandbox("fs-tail-parity-");
      if (row.kind === "guard") {
        await runGuard(fixture.sb);
        return;
      }
      if (row.kind === "stream") {
        await runStream({ fixture, row });
        return;
      }
      const name: string = row.data?.file ?? "";
      await fs.writeFile(path.join(fixture.root, name), row.data?.body ?? "");
      const verbose: Awaited<ReturnType<typeof runSpec>> = await runSpec(tailTool, { paths: [name], follow: true, verbose: true, timeoutMs: 100, intervalMs: 50 }, fixture.sb);
      expect(verbose.result.stdout.toString()).toContain(`==> ${name} <==`);
      const controller: AbortController = new AbortController();
      controller.abort();
      const aborted: Awaited<ReturnType<typeof runSpec>> = await runSpec(tailTool, { paths: [name], follow: true }, fixture.sb, { signal: controller.signal });
      expect(aborted.result.stdout.length).toBe(0);
    });
  }
});
