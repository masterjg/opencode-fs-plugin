import * as fs from "node:fs/promises";
import * as path from "node:path";
import { magic0o1000, magic0o7777, magic1, magic8 } from "../magic-numbers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { eachSequential } from "../../src/core/sequential.js";
import { errorOf } from "../values.js";
import { expect } from "vitest";
import type { GatedRun } from "../gated.js";
import { pathExists } from "../helpers.js";
import type { PermissionAssertInput } from "../../src/core/permissions.js";

/**
 * Asserts a permission denial was recorded.
 *
 * @param run - Gated run.
 */
export const denied = (run: (((DeepReadonly<GatedRun>)))): ((void)) => {
  expect(run.error).toBeInstanceOf(Error);
  expect(errorOf(run.error).message).toBe("permission denied by test");
  expect(run.requests).toContainEqual(expect.objectContaining({ action: "external_directory" }));
};

/**
 * Collects requested resources for one action.
 *
 * @param run - Gated run.
 * @param action - Permission action.
 * @returns The requested resources.
 */
export const requested = (run: (((DeepReadonly<GatedRun>))), action: (((string)))): ((string[])) => run.requests
    .filter((request: (((DeepReadonly<PermissionAssertInput>)))) : ((boolean)) => request.action === action)
    .flatMap((request: (((DeepReadonly<PermissionAssertInput>)))) : ((string[])) => [...request.resources]);

/**
 * Asserts an external-directory denial for one outside directory.
 *
 * @param run - Gated run.
 * @param outside - Outside directory.
 */
export const external = (run: (((DeepReadonly<GatedRun>))), outside: (((string)))): ((void)) => {
  denied(run);
  expect(requested(run, "external_directory")).toContain(`${outside}/*`);
};

/**
 * Asserts a stable error code.
 *
 * @param run - Gated run.
 * @param code - Expected error code.
 */
export const err = (run: (((DeepReadonly<GatedRun>))), code: (((string)))): ((void)) => {
  expect(run.error).toMatchObject({ code });
};

/**
 * Asserts a gated run succeeded.
 *
 * @param run - Gated run.
 */
export const ok = (run: (((DeepReadonly<GatedRun>)))): ((void)) => {
  expect(run.error).toBeUndefined();
};

/**
 * Asserts no request mentioned a resource.
 *
 * @param run - Gated run.
 * @param resource - Resource name.
 */
export const noRequest = (run: (((DeepReadonly<GatedRun>))), resource: (((string)))): ((void)) => {
  expect(run.requests.every((request: (((DeepReadonly<PermissionAssertInput>)))) : ((boolean)) => !request.resources.includes(resource))).toBe(true);
};

/**
 * Asserts a file's text content.
 *
 * @param target - File path.
 * @param content - Expected content.
 * @returns Resolves after checking.
 */
export const file = async function file(target: (((string))), content: (((string)))): ((Promise<void>)) {
  expect(await fs.readFile(target, "utf8")).toBe(content);
};

/**
 * Asserts whether a path is a symbolic link.
 *
 * @param target - Path to inspect.
 * @param value - Expected link state.
 * @returns Resolves after checking.
 */
export const link = async (target: (((string))), value: (((boolean))) = true): ((Promise<void>)) => {
  expect((await fs.lstat(target)).isSymbolicLink()).toBe(value);
};

/**
 * Asserts a path does not exist.
 *
 * @param target - Path to inspect.
 * @returns Resolves after checking.
 */
export const missing = async (target: (((string)))): ((Promise<void>)) => {
  expect(await pathExists(target)).toBe(false);
};

/**
 * Asserts a path's low twelve mode bits.
 *
 * @param target - Path to inspect.
 * @param expected - Expected mode bits.
 * @returns Resolves after checking.
 */
export const mode = async (target: (((string))), expected: (((number)))): ((Promise<void>)) => {
  const raw: number = (await fs.stat(target)).mode;
  expect(raw % (magic0o7777 + magic1)).toBe(expected);
};

/**
 * Asserts a path's setuid/setgid mode bits.
 *
 * @param target - Path to inspect.
 * @param expected - Expected special mode bits.
 * @returns Resolves after checking.
 */
export const specialMode = async (target: (((string))), expected: (((number)))): ((Promise<void>)) => {
  const raw: number = (await fs.stat(target)).mode;
  expect(Math.floor(raw / magic0o1000) % magic8 * magic0o1000).toBe(expected);
};

/**
 * Asserts modes for several entries below a directory.
 *
 * @param root - Path root.
 * @param directory - Directory below root.
 * @param entries - Expected name and mode pairs.
 * @returns Resolves after checking.
 */
export const modes = async (root: (((string))), directory: (((string))), entries: (((readonly (readonly [string, number])[])))): ((Promise<void>)) => {
  await eachSequential(entries, async ([name, value]): ((Promise<void>)) => {await mode(path.join(root, directory, name), value);});
};
