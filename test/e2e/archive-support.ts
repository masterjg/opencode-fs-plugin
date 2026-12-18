import * as fs from "node:fs/promises";
import * as path from "node:path";
import { emptyNameZip, endOfCentralDirectory, fieldBuffer, gzipKeep, gzipRoundTrip, patched, zipBytes, zipCorrupt, zipEmpty, zipEncrypted, zipOverwrite } from "./archive-zip.js";
import { extractOut, roundTrip, seed, seedCreate, setup, type Trip } from "./archive-common.js";
import { getRuntime, withRuntime } from "../../src/core/runtime.js";
import { magic0, magic1, magic2 } from "../magic-numbers.js";
import { namedKey117, namedKey120, namedKey123, namedKey143 } from "../named-keys.js";
import { pathExists, runSpec } from "../helpers.js";
import type { CaseContext } from "../cases.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { diffTool } from "../../src/tools/diff.js";
import { expect } from "vitest";
import { mktempTool } from "../../src/tools/mktemp.js";
import { NO_VALUE } from "../../src/core/absent.js";
import { runtimeEnv } from "../setup-runtime.js";
import { trashTool } from "../../src/tools/trash.js";

export type { Trip };

/**
 * Compares files and directories with diff.
 *
 * @param context - Fixture context.
 */
const diffCompare = (async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await seed((root), ({ "a": "one\n", "b": "two\n" }));
  const diff = (await runSpec((diffTool), ({ left: "a", right: "b" }), (sb)));
  expect((diff.result.exitCode)).toBe((magic1));
  expect((diff.result.stdout.toString())).toContain(("-one"));
  expect((diff.result.stdout.toString())).toContain(("+two"));
  const brief = (await runSpec((diffTool), ({ brief: true, left: "a", right: "b" }), (sb)));
  expect((brief.result.stdout.toString())).toContain(("differ"));
  await seed((root), ({ same: "one\n" }));
  const same = (await runSpec((diffTool), ({ left: "a", right: "same" }), (sb)));
  expect((same.result.exitCode)).toBe((magic0));
  await seed((root), ({ [namedKey120]: "same\n", [namedKey123]: "x", [namedKey143]: "same\n" }));
  const dirs = (await runSpec((diffTool), ({ left: "left", recursive: true, right: "right" }), (sb)));
  expect((dirs.result.stdout.toString())).toContain(("Only in"));
  await expect((runSpec((diffTool), ({ left: "left", recursive: true, right: "a" }), (sb)))).resolves.toBeTruthy();
});

/**
 * Creates unique files and directories with mktemp.
 *
 * @param context - Fixture context.
 */
const mktempUnique = (async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const file = (await runSpec((mktempTool), ({ template: "x.XXX", tmpdir: root }), (sb)));
  const filePath: string = (file.result.stdout.toString().trim());
  expect((await pathExists((filePath)))).toBe((true));
  const dir = (await runSpec((mktempTool), ({ directory: true, suffix: ".suf", template: "d.XXX", tmpdir: root }), (sb)));
  const dirPath: string = (dir.result.stdout.toString().trim());
  expect((dirPath.endsWith((".suf")))).toBe((true));
  expect((await pathExists((dirPath)))).toBe((true));
  await expect((runSpec((mktempTool), ({ template: "no-x", tmpdir: root }), (sb)))).rejects.toMatchObject(({ code: "invalid" }));
});

/**
 * Moves paths into the XDG trash.
 *
 * @param context - Fixture context.
 */
const trashXdg = (async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  runtimeEnv().XDG_DATA_HOME = path.join((root), ("data"));
  await seed((root), ({ "a": "a", "b": "b" }));
  const result = (await runSpec((trashTool), ({ paths: ["a", "b"] }), (sb)));
  expect((result.result.metadata)).toMatchObject(({ trashed: ["a", "b"] }));
  expect((await pathExists((path.join((root), ("a")))))).toBe((false));
  expect(((await fs.readdir((path.join((root), ("data/Trash/files"))))).sort())).toEqual((["a", "b"]));
  expect((await fs.readdir((path.join((root), ("data/Trash/info")))))).toHaveLength((magic2));
});

/**
 * Moves paths into the home trash directory.
 *
 * @param context - Fixture context.
 */
const trashHome = (async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const previousHome: string | undefined = (runtimeEnv().HOME);
  delete runtimeEnv().XDG_DATA_HOME;
  runtimeEnv().HOME = root;
  try {
    await seed((root), ({ [namedKey117]: "x" }));
    const result = (await runSpec((trashTool), ({ paths: ["home.txt"] }), (sb)));
    expect((result.result.metadata)).toMatchObject(({ trashed: ["home.txt"] }));
    expect((await pathExists((path.join((root), (".local/share/Trash/files/home.txt")))))).toBe((true));
    expect((await fs.readdir((path.join((root), (".local/share/Trash/info")))))).toHaveLength((magic1));
  } finally {
    if (previousHome === NO_VALUE) {delete runtimeEnv().HOME;}
    else {runtimeEnv().HOME = previousHome;}
  }
});

/**
 * Uses the runtime home directory when HOME is unset.
 *
 * @param context - Fixture context.
 */
const trashRuntimeHome = (async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  delete runtimeEnv().XDG_DATA_HOME;
  delete runtimeEnv().HOME;
  await seed((root), ({ [namedKey117]: "x" }));
  const result = (await withRuntime(
    ({ ...getRuntime(), homedir: (): string => root }),
    (async () : Promise<{ result: { metadata?: unknown } }> => await runSpec((trashTool), ({ paths: ["home.txt"] }), (sb))),
  ));
  expect((result.result.metadata)).toMatchObject(({ trashed: ["home.txt"] }));
  expect((await pathExists((path.join((root), (".local/share/Trash/files/home.txt")))))).toBe((true));
});

/** Fixture helpers keyed by operation. */
export const fx = ({
  diffCompare,
  emptyNameZip,
  endOfCentralDirectory,
  extractOut,
  fieldBuffer,
  gzipKeep,
  gzipRoundTrip,
  mktempUnique,
  patched,
  roundTrip,
  seed,
  seedCreate,
  setup,
  trashHome,
  trashRuntimeHome,
  trashXdg,
  zipBytes,
  zipCorrupt,
  zipEmpty,
  zipEncrypted,
  zipOverwrite,
});
