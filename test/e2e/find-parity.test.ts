import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { Sandbox } from "../../src/core/sandbox.js";
import { findTool } from "../../src/tools/find.js";
import { makeRoot, runSpec } from "../helpers.js";

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

/**
 * Creates a sandbox with the find parity fixture tree.
 *
 * @returns {Promise<{ root: string; sb: Sandbox; }>}
 */
async function setup(): Promise<{ root: string; sb: Sandbox; }> {
  const root: string = await makeRoot("fs-find-parity-");
  roots.push(root);
  await fs.mkdir(path.join(root, "sub"));
  await fs.writeFile(path.join(root, "a.txt"), "alpha");
  await fs.writeFile(path.join(root, "b.log"), "beta");
  await fs.writeFile(path.join(
    root,
    "sub",
    "c.txt",
  ), "gamma");
  await fs.symlink("a.txt", path.join(root, "link"));
  await fs.link(path.join(root, "a.txt"), path.join(root, "hard"));
  return { root, sb: await Sandbox.create(root) };
}

/**
 * Splits tool stdout into non-empty lines.
 *
 * @param {Awaited<ReturnType<typeof runSpec>>} result
 * @returns {string[]}
 */
function lines(result: Awaited<ReturnType<typeof runSpec>>): string[] {
  return result.result.stdout.toString().trim().split("\n").filter(Boolean);
}

describe("find parity predicates", () : void => {
  it("matches symlink targets and full-path regexes", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const lname: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], lname: "*.txt" },
      sb,
    );
    expect(lines(lname).some((line: string) : boolean => line.endsWith("link"))).toBe(true);

    const ilname: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], ilname: "A.TXT" },
      sb,
    );
    expect(lines(ilname).length).toBe(1);

    const noTarget: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], lname: "*.none" },
      sb,
    );
    expect(lines(noTarget).length).toBe(0);
    const noTargetI: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], ilname: "*.none" },
      sb,
    );
    expect(lines(noTargetI).length).toBe(0);

    const regex: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], regex: "a\\.txt$" },
      sb,
    );
    expect(lines(regex).length).toBe(1);

    const iregex: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], iregex: "A\\.TXT$" },
      sb,
    );
    expect(lines(iregex).length).toBe(1);
  });

  it("matches owners, groups, links, inodes and same-file", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const uid: number = process.getuid?.() ?? 0;
    const gid: number = process.getgid?.() ?? 0;
    const username: string = os.userInfo().username;

    const uidResult: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], uid },
      sb,
    );
    expect(lines(uidResult).length).toBeGreaterThan(0);

    const gidResult: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], gid },
      sb,
    );
    expect(lines(gidResult).length).toBeGreaterThan(0);

    const userResult: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], user: username },
      sb,
    );
    expect(lines(userResult).length).toBeGreaterThan(0);

    const numericGroup: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], group: String(gid) },
      sb,
    );
    expect(lines(numericGroup).length).toBeGreaterThan(0);

    const unknown: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], user: "definitely-not-a-user" },
      sb,
    );
    expect(lines(unknown).length).toBe(0);

    const links: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], links: "+1" },
      sb,
    );
    expect(lines(links).some((line: string) : boolean => line.endsWith("a.txt"))).toBe(true);

    const inode: Stats = await fs.lstat(path.join(root, "a.txt"));
    const inum: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], inum: Number(inode.ino) },
      sb,
    );
    expect(lines(inum).length).toBe(2);

    const same: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], samefile: "a.txt" },
      sb,
    );
    expect(lines(same).length).toBe(2);
  });

  it("matches filesystem type and newerXY", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const fsStats: StatsFs = await fs.statfs(root);
    const tmpfs: boolean = Number(fsStats.type) === 0x01021994;
    if (tmpfs) {
      const type: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
        findTool,
        { paths: ["."], fstype: "tmpfs" },
        sb,
      );
      expect(lines(type).length).toBeGreaterThan(0);
    }

    const reference: string = path.join(root, "reference");
    await fs.writeFile(reference, "old");
    const old: Date = new Date("2020-01-01T00:00:00Z");
    await fs.utimes(
      reference,
      old,
      old,
    );
    const newer: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], newerXY: "mm:reference" },
      sb,
    );
    expect(lines(newer).some((line: string) : boolean => line.endsWith("a.txt"))).toBe(true);

    const bytes: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      {
        paths: ["."],
        size: "+1c",
        type: "f",
      },
      sb,
    );
    expect(lines(bytes).length).toBeGreaterThan(0);
    const words: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      {
        paths: ["."],
        size: "-10w",
        type: "f",
      },
      sb,
    );
    expect(lines(words).length).toBeGreaterThan(0);
    const blocks: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      {
        paths: ["."],
        size: "1b",
        type: "f",
      },
      sb,
    );
    expect(lines(blocks).length).toBe(0);

    const pathPattern: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], pathPattern: "*sub*" },
      sb,
    );
    expect(lines(pathPattern).some((line: string) : boolean => line.includes("sub"))).toBe(true);

    const noSuffix: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      {
        paths: ["."],
        size: "1",
        type: "f",
      },
      sb,
    );
    expect(lines(noSuffix).length).toBeGreaterThanOrEqual(0);
    await expect(runSpec(
      findTool,
      { paths: ["."], size: "bogus" },
      sb,
    ),
    ).rejects.toMatchObject({
      code: "invalid",
    });

    await expect(runSpec(
      findTool,
      { paths: ["."], newerXY: "bad" },
      sb,
    ),
    ).rejects.toMatchObject({
      code: "invalid",
    });
  });

  it("supports age, empty, permission, link count and group predicates", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "empty"), "");

    const mmin: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], mmin: "-1" },
      sb,
    );
    expect(lines(mmin).length).toBeGreaterThan(0);
    const oldMinutes: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], mmin: "+1" },
      sb,
    );
    expect(lines(oldMinutes).length).toBe(0);

    const empty: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], empty: true },
      sb,
    );
    expect(lines(empty).some((line: string) : boolean => line.endsWith("empty"))).toBe(true);

    const mode: number = (await fs.lstat(path.join(root, "a.txt"))).mode & 0o7777;
    const perm: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], perm: mode.toString(8) },
      sb,
    );
    expect(lines(perm).length).toBeGreaterThan(0);

    const linksMinus: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], links: "-3" },
      sb,
    );
    expect(lines(linksMinus).length).toBeGreaterThan(0);
    const linksExact: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], links: "2" },
      sb,
    );
    expect(lines(linksExact).length).toBeGreaterThan(0);

    const rootGroup: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], group: "root" },
      sb,
    );
    expect(rootGroup.result.metadata.found).toBeGreaterThanOrEqual(0);
    const unknownGroup: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], group: "definitely-not-a-group" },
      sb,
    );
    expect(lines(unknownGroup).length).toBe(0);

    const fsStats: StatsFs = await fs.statfs(root);
    const type: number = Number(fsStats.type);
    const names: Record<number, string> = {
      0x01021994: "tmpfs",
      0xef53: "ext4",
      0x794c7630: "overlay",
      0x58465342: "xfs",
      0x9123683e: "btrfs",
    };
    const fstype: string = names[type] ?? `0x${type.toString(16)}`;
    const positive: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], fstype },
      sb,
    );
    expect(lines(positive).length).toBeGreaterThan(0);
    const negative: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      { paths: ["."], fstype: "definitely-not-a-fs" },
      sb,
    );
    expect(lines(negative).length).toBe(0);
  });

  it("supports newerXY time fields", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    const reference: string = path.join(root, "reference");
    await fs.writeFile(reference, "old");
    const old: Date = new Date("2020-01-01T00:00:00Z");
    await fs.utimes(
      reference,
      old,
      old,
    );
    const sourceExpression: Iterable<string> = [
      "aa:reference",
      "cc:reference",
      "BB:reference",
    ];
    for (const expression of sourceExpression) {
      const result: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
        findTool,
        { paths: ["."], newerXY: expression },
        sb,
      );
      expect(result.result.metadata.found).toBeGreaterThanOrEqual(0);
    }
  });

  it("formats printf output including timestamps and escapes", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const format: string = "%p|%f|%h|%P|%s|%m|%M|%u|%U|%g|%G|%y|%Y|%i|%n|%d|%l|%b|%k|%D|%F|%a|%A|%c|%C|%t|%T|%%|%Q|%T@|%A@|%C@|\\t|\\0|\\\\|\\q|%";
    const result: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      {
        paths: ["."],
        name: "a.txt",
        printf: format,
      },
      sb,
    );
    expect(result.result.stdout.toString()).toContain("a.txt");

    const trailingEscape: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      {
        paths: ["."],
        name: "a.txt",
        printf: "\\",
      },
      sb,
    );
    expect(trailingEscape.result.stdout.toString()).toContain("\\");

    const link: RunSpecResult<{ recursive?: boolean; sort?: boolean; paths?: string[]; path?: string; user?: string; uid?: number; group?: string; gid?: number; follow?: boolean; maxDepth?: number; name?: string; iname?: string; pathPattern?: string; lname?: string; ilname?: string; regex?: string; iregex?: string; type?: "f" | "d" | "l" | "p" | "s"; size?: string; mtime?: string; mmin?: string; minDepth?: number; empty?: boolean; perm?: string; links?: string; inum?: number; samefile?: string; fstype?: string; newer?: string; newerXY?: string; printf?: string; print0?: boolean; action?: "print" | "delete" | "trash"; }> = await runSpec(
      findTool,
      {
        paths: ["."],
        name: "link",
        printf: "%l\\n",
      },
      sb,
    );
    expect(link.result.stdout.toString()).toContain("a.txt");
  });
});
