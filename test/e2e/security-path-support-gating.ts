import * as fs from "node:fs/promises";
import { expectUnchanged, type Fixture, linkAt, modeOf } from "./security-path-support-fixtures.js";
import { type GatedRun, runGated } from "../gated.js";
import type { AnySpec } from "../cases.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { errorOf } from "../values.js";
import { expect } from "vitest";
import { NO_VALUE } from "../../src/core/absent.js";
import { pathExists } from "../helpers.js";
import type { PermissionAssertInput } from "../../src/core/permissions.js";
import type { Stats } from "node:fs";
import type { ToolSpec } from "../../src/core/types.js";
import { truncateTool } from "../../src/tools/truncate.js";

export interface DanglingOptions {
  action: string;
  allowed: unknown;
  denied: unknown;
  fixture: Fixture;
  missing: string;
  spec: AnySpec;
}

export interface ReferenceTruncateOptions {
  after: number;
  before: DeepReadonly<Stats>;
  fixture: Fixture;
  local: string;
}

export interface ModeChangeOptions {
  after: number;
  allowed: unknown;
  before: number;
  boundary: string;
  denied: unknown;
  fixture: Fixture;
  spec: AnySpec;
  target: string;
}

/**
 * Denies external directory access.
 *
 * @param request - Permission request.
 * @returns True when external directory access is requested.
 */
const denyExternal = (function denyExternal({ action }: (PermissionAssertInput)): boolean {
  return action === "external_directory";
});

/**
 * Asserts that the run failed on an external directory denial.
 *
 * @param run - Recorded run.
 * @param options - Denial boundary.
 */
const expectDenied = (function expectDenied(run: (DeepReadonly<GatedRun>), options: (DeepReadonly<{ boundary: string }>)): void {
  expect(run.error).toBeInstanceOf(Error);
  expect(errorOf(run.error).message).toBe("permission denied by test");
  expect(run.requests).toEqual([
    expect.objectContaining({
      action: "external_directory",
      resources: [`${options.boundary}/*`],
    }),
  ]);
});

/**
 * Lists the requested resources for one action.
 *
 * @param run - Recorded run.
 * @param action - Permission action.
 * @returns Requested resources.
 */
export const resourceList = ((run: (DeepReadonly<GatedRun>), action: (string)): string[] =>
  run.requests.flatMap((request: (PermissionAssertInput)) : string[] => request.action === action ? [...request.resources] : []));

/**
 * Asserts that one action requested a resource.
 *
 * @param run - Recorded run.
 * @param action - Permission action.
 * @param target - Expected resource.
 */
export const expectResource = (function expectResource(run: (DeepReadonly<GatedRun>), action: (string), target: (string)): void {
  expect(resourceList(run, action)).toContain(target);
});

/**
 * Asserts that one action requested exactly the given resources.
 *
 * @param run - Recorded run.
 * @param action - Permission action.
 * @param targets - Expected resources.
 */
export const expectResources = ((run: (DeepReadonly<GatedRun>), action: (string), targets: (readonly string[])): void => {
  expect(resourceList(run, action)).toEqual(expect.arrayContaining([...targets]));
});

/**
 * Asserts that no external directory permission was requested.
 *
 * @param run - Recorded run.
 */
export const noExternal = (function noExternal(run: (DeepReadonly<GatedRun>)): void {
  expect(run.requests.some((request: (PermissionAssertInput)) : boolean => request.action === "external_directory")).toBe(false);
});

/**
 * Runs a tool, denying external access when a boundary is given.
 *
 * @param spec - Tool under test.
 * @param raw - Raw tool input.
 * @param fixture - Test fixture.
 * @param boundary - Boundary directory that must be requested and denied.
 * @returns The run.
 */
export const runWithBoundary = (async <I>(spec: (DeepReadonly<ToolSpec<I>>), raw: (unknown), fixture: (DeepReadonly<Fixture>), boundary?: (string)): Promise<GatedRun> => {
  const run: GatedRun = await runGated(spec, raw, fixture.sb, boundary === NO_VALUE ? NO_VALUE : denyExternal);
  if (boundary === NO_VALUE) {expect(run.error).toBeUndefined();}
  else {expectDenied(run, { boundary });}
  return run;
});

/**
 * Exercises a denied and an allowed chmod, checking the mode around both.
 *
 * @param options - Mode change scenario.
 * @returns The allowed run.
 */
export const expectModeChange = (async function expectModeChange(options: (DeepReadonly<ModeChangeOptions>)): Promise<GatedRun> {
  const { after, allowed, before, boundary, denied, fixture, spec, target }: ModeChangeOptions = options;
  await runWithBoundary(spec, denied, fixture, boundary);
  expect(await modeOf(target)).toBe(before);
  const run: GatedRun = await runWithBoundary(spec, allowed, fixture);
  expect(await modeOf(target)).toBe(after);
  return run;
});

/**
 * Exercises denial and creation through a dangling external symlink.
 *
 * @param options - Creation scenario.
 * @returns The allowed run.
 */
export const expectDanglingCreation = (async function expectDanglingCreation(options: (DeepReadonly<DanglingOptions>)): Promise<GatedRun> {
  const { spec, fixture, missing, action, denied, allowed }: DanglingOptions = options;
  await linkAt(fixture, "dangling", missing);
  await runWithBoundary(spec, denied, fixture, fixture.outside);
  expect(await pathExists(missing)).toBe(false);
  const run: GatedRun = await runWithBoundary(spec, allowed, fixture);
  expect(await pathExists(missing)).toBe(true);
  expectResource(run, action, missing);
  return run;
});

/**
 * Exercises a denied and an allowed truncate through an external reference.
 *
 * @param options - Reference truncate scenario.
 * @returns The allowed run.
 */
export const expectReferenceTruncate = (async function expectReferenceTruncate(
  options: (DeepReadonly<ReferenceTruncateOptions>),
): Promise<GatedRun> {
  const { fixture, local, before, after }: ReferenceTruncateOptions = options;
  await runWithBoundary(truncateTool, { paths: ["local"], reference: "reference" }, fixture, fixture.outside);
  await expectUnchanged(local, before, ["size", "mtimeMs"]);
  const run: GatedRun = await runWithBoundary(truncateTool, { paths: ["local"], reference: "reference" }, fixture);
  expect((await fs.stat(local)).size).toBe(after);
  return run;
});
