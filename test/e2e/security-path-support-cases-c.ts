import * as fs from "node:fs/promises";
import * as path from "node:path";
import { chownCallsSince, chownMark, expectChownCall } from "./security-path-support-chown.js";
import { expectModeChange, expectReferenceTruncate, expectResource, runWithBoundary } from "./security-path-support-gating.js";
import { expectUnchanged, type Fixture, isoMtime, linkAt, modeOf, type MutationCase } from "./security-path-support-fixtures.js";
import { type GatedRun, runGated } from "../gated.js";
import { magic0, magic0o1000, magic0o600, magic0o640, magic0o750 } from "../magic-numbers.js";
import { chmodTool } from "../../src/tools/chmod.js";
import { chownTool } from "../../src/tools/chown.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { expect } from "vitest";
import type { Stats } from "node:fs";
import { touchTool } from "../../src/tools/touch.js";
import { truncateTool } from "../../src/tools/truncate.js";

/**
 * Checks chmod and chown through a parent symlink to the external target.
 *
 * @param fixture - Test fixture.
 * @param uid - Target owner.
 * @param before - External target snapshot.
 */
const expectNoDereferenceTargetChown = ((async (fixture: (DeepReadonly<Fixture>), uid: (number), before: (DeepReadonly<Stats>)): ((Promise<void>)) => {
  const chmodAllowed: ((GatedRun)) = await expectModeChange({
    after: (magic0o600),
    allowed: ({ mode: ("600"), noDereference: (true), paths: (["aliasdir/target.txt"]) }),
    before: (before.mode % magic0o1000),
    boundary: (fixture.outside),
    denied: ({ mode: ("600"), noDereference: (true), paths: (["aliasdir/target.txt"]) }),
    fixture,
    spec: (chmodTool),
    target: (fixture.external),
  });
  expectResource(chmodAllowed, "fs_chmod", fixture.external);
  const chownDeniedMark: ((number)) = chownMark();
  await runWithBoundary(chownTool, { noDereference: (true), paths: (["aliasdir/target.txt"]), uid }, fixture, fixture.outside);
  expect(chownCallsSince(chownDeniedMark)).toEqual([]);
  await expectUnchanged(fixture.external, before, ["uid", "gid"]);
  const chownAllowedMark: ((number)) = chownMark();
  const chownAllowed: ((GatedRun)) = await runWithBoundary(chownTool, { noDereference: (true), paths: (["aliasdir/target.txt"]), uid }, fixture);
  expectResource(chownAllowed, "fs_chown", fixture.external);
  expectChownCall(chownAllowedMark, "lchown", fixture.external, uid, before.gid);
}));

/**
 * Checks chown and chmod through a parent symlink to a symlink link.
 *
 * @param fixture - Test fixture.
 * @param uid - Target owner.
 * @param before - External target snapshot.
 */
const expectNoDereferenceLinkChown = ((async (fixture: (DeepReadonly<Fixture>), uid: (number), before: (DeepReadonly<Stats>)): ((Promise<void>)) => {
  const link: ((string)) = path.join(fixture.outside, "link");
  await fs.symlink(fixture.external, link);
  const linkBefore: ((Stats)) = await fs.lstat(link);
  const linkDeniedMark: ((number)) = chownMark();
  await runWithBoundary(chownTool, { noDereference: (true), paths: (["aliasdir/link"]), uid }, fixture, fixture.outside);
  await expectUnchanged(link, linkBefore, ["uid", "gid"]);
  expect(chownCallsSince(linkDeniedMark)).toEqual([]);
  expect((await fs.lstat(link)).isSymbolicLink()).toBe(true);
  const linkAllowedMark: ((number)) = chownMark();
  const linkAllowed: ((GatedRun)) = await runWithBoundary(chownTool, { noDereference: (true), paths: (["aliasdir/link"]), uid }, fixture);
  expectResource(linkAllowed, "fs_chown", link);
  expectChownCall(linkAllowedMark, "lchown", link, uid, linkBefore.gid);
  expect((await fs.lstat(link)).isSymbolicLink()).toBe(true);
  expect((await fs.lstat(fixture.external)).uid).toBe(before.uid);
  const targetMode: ((number)) = await modeOf(fixture.external);
  const linkChmod: ((GatedRun)) = await runGated(chmodTool, { mode: ("640"), noDereference: (true), paths: (["aliasdir/link"]) }, fixture.sb);
  expect(linkChmod.error).toMatchObject({ code: ("unsupported") });
  expect(await modeOf(fixture.external)).toBe(targetMode);
}));

/**
 * Checks directory-target and reference chmod mutations.
 *
 * @param fixture - Test fixture.
 * @param local - Local file path.
 */
const expectDirectoryModes = ((async (fixture: (DeepReadonly<Fixture>), local: (string)): ((Promise<void>)) => {
  await linkAt(fixture, "alias", fixture.tree);
  const chmodAllowed: ((GatedRun)) = await expectModeChange({
    after: (magic0o750),
    allowed: ({ mode: ("750"), paths: (["alias"]) }),
    before: (await modeOf(fixture.tree)),
    boundary: (fixture.tree),
    denied: ({ mode: ("750"), paths: (["alias"]) }),
    fixture,
    spec: (chmodTool),
    target: (fixture.tree),
  });
  expectResource(chmodAllowed, "fs_chmod", fixture.tree);
  await linkAt(fixture, "reference", fixture.tree);
  await expectModeChange({
    after: (magic0o750),
    allowed: ({ paths: (["local"]), reference: ("reference") }),
    before: (await modeOf(local)),
    boundary: (fixture.outside),
    denied: ({ paths: (["local"]), reference: ("reference") }),
    fixture,
    spec: (chmodTool),
    target: (local),
  });
}));

/**
 * Checks truncate against a directory target and reference boundary.
 *
 * @param fixture - Test fixture.
 * @param local - Local file path.
 */
const expectTreeReferenceBoundaries = ((async (fixture: (DeepReadonly<Fixture>), local: (string)): ((Promise<void>)) => {
  const treeBefore: ((Stats)) = await fs.lstat(fixture.tree);
  await runWithBoundary(truncateTool, { paths: (["alias"]), size: ("1") }, fixture, fixture.tree);
  await expectUnchanged(fixture.tree, treeBefore, ["mode", "size"]);
  const treeSize: ((number)) = (await fs.lstat(fixture.tree)).size;
  const localBefore: ((Stats)) = await fs.lstat(local);
  await expectReferenceTruncate({ after: (treeSize), before: (localBefore), fixture, local });
}));

/**
 * Checks touch against a directory target and reference boundary.
 *
 * @param fixture - Test fixture.
 * @param local - Local file path.
 */
const expectTreeTouchBoundaries = ((async (fixture: (DeepReadonly<Fixture>), local: (string)): ((Promise<void>)) => {
  const touchBefore: ((Stats)) = await fs.lstat(fixture.tree);
  await runWithBoundary(touchTool, { paths: (["alias"]) }, fixture, fixture.tree);
  await expectUnchanged(fixture.tree, touchBefore, ["mtimeMs", "atimeMs"]);
  const treeTime: ((Date)) = new Date("2018-04-03T02:01:00Z");
  await fs.utimes(fixture.tree, treeTime, treeTime);
  const localTime: ((string)) = await isoMtime(local);
  await runWithBoundary(touchTool, { paths: (["local"]), reference: ("reference") }, fixture, fixture.outside);
  expect(await isoMtime(local)).toBe(localTime);
  await runWithBoundary(touchTool, { paths: (["local"]), reference: ("reference") }, fixture);
  expect(await isoMtime(local)).toBe(treeTime.toISOString());
}));

export const MUTATION_CASES_C: ((readonly MutationCase[])) = [
  ["resolves parent symlinks for noDereference mutations", async (fixture: (DeepReadonly<Fixture>)) : ((Promise<void>)) => {
    const uid: ((number)) = process.getuid?.() ?? magic0;
    const before: ((Stats)) = await fs.lstat(fixture.external);
    await linkAt(fixture, "aliasdir", fixture.outside);
    await expectNoDereferenceTargetChown(fixture, uid, before);
    await expectNoDereferenceLinkChown(fixture, uid, before);
  }],
  ["gates noDereference touch and truncate through a parent symlink", async (fixture: (DeepReadonly<Fixture>)) : ((Promise<void>)) => {
    const touchBefore: ((Stats)) = await fs.lstat(fixture.external);
    await linkAt(fixture, "aliasdir", fixture.outside);
    const touchDenied: ((GatedRun)) = await runWithBoundary(touchTool, { noDereference: (true), paths: (["aliasdir/target.txt"]) }, fixture, fixture.outside);
    expect(touchDenied.requests[magic0]?.resources).toEqual([`${fixture.outside}/*`]);
    await expectUnchanged(fixture.external, touchBefore, ["atimeMs", "mtimeMs"]);
    const truncateBefore: ((Stats)) = await fs.lstat(fixture.external);
    const truncateDenied: ((GatedRun)) = await runWithBoundary(truncateTool, { noDereference: (true), paths: (["aliasdir/target.txt"]), size: ("0") }, fixture, fixture.outside);
    expect(truncateDenied.requests[magic0]?.resources).toEqual([`${fixture.outside}/*`]);
    await expectUnchanged(fixture.external, truncateBefore, ["size", "mode", "mtimeMs"]);
    expect(await fs.readFile(fixture.external, "utf8")).toBe("external");
  }],
  ["refuses chown on the sandbox root before permission or mutation", async (fixture: (DeepReadonly<Fixture>)) : ((Promise<void>)) => {
    const uid: ((number)) = process.getuid?.() ?? magic0;
    const before: ((Stats)) = await fs.lstat(fixture.root);
    const mark: ((number)) = chownMark();
    const run: ((GatedRun)) = await runGated(chownTool, { paths: (["."]), uid }, fixture.sb);
    expect(run.error).toMatchObject({ code: ("outside") });
    expect(run.requests).toHaveLength(magic0);
    expect(chownCallsSince(mark)).toEqual([]);
    expect((await fs.lstat(fixture.root)).uid).toBe(before.uid);
  }],
  ["uses directory targets and conservative reference boundaries", async (fixture: (DeepReadonly<Fixture>)) : ((Promise<void>)) => {
    const local: ((string)) = path.join(fixture.root, "local");
    await fs.writeFile(local, "1234");
    await fs.chmod(local, magic0o640);
    await expectDirectoryModes(fixture, local);
    await expectTreeReferenceBoundaries(fixture, local);
    await expectTreeTouchBoundaries(fixture, local);
  }],
];
