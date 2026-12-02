import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { Sandbox } from "../../src/core/sandbox.js";
import { lsTool } from "../../src/tools/ls.js";
import { makeRoot, runSpec } from "../helpers.js";

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

/**
 * Creates a sandbox with the ls parity fixture files.
 *
 * @returns {Promise<{ root: string; sb: Sandbox; }>}
 */
async function setup(): Promise<{ root: string; sb: Sandbox; }> {
  const root: string = await makeRoot("fs-ls-parity-");
  roots.push(root);
  await fs.mkdir(path.join(root, "dir"));
  await fs.writeFile(path.join(root, "a.log"), "a");
  await fs.writeFile(path.join(root, "b.txt"), "b");
  await fs.writeFile(path.join(root, "v1.10"), "x");
  await fs.writeFile(path.join(root, "v1.2"), "x");
  await fs.writeFile(path.join(root, "b1"), "x");
  await fs.writeFile(path.join(root, "a1"), "x");
  await fs.symlink("a.log", path.join(root, "link"));
  return { root, sb: await Sandbox.create(root) };
}

describe("ls parity flags", () : void => {
  it("supports block sizes, numeric ids, owner/group omission and quoting", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const sized: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { size: true },
      sb,
    );
    expect(sized.result.stdout.toString()).toMatch(/^\d+ /m);

    const numeric: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { numericIds: true },
      sb,
    );
    expect(numeric.result.stdout.toString()).toMatch(/^[-dl].*\s\d+\s\d+\s/);

    const long: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { long: true },
      sb,
    );
    const noOwner: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { noOwner: true },
      sb,
    );
    const noGroup: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { noGroup: true },
      sb,
    );
    const longSized: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      {
        long: true,
        size: true,
        human: true,
      },
      sb,
    );
    expect(longSized.result.stdout.toString()).toMatch(/\d+(?:\.\d+)?[KMG]? /);
    /**
     * Counts the whitespace-separated fields of the first non-total line.
     *
     * @param {string} value
     * @returns {number}
     */
    const fieldCount: (value: string) => number = (value: string): number => {
      const line: string | undefined = value.split("\n").find((entry: string) : boolean => !entry.startsWith("total "));
      if (line === undefined) throw new Error("expected a non-total line");
      return line.trim().split(/\s+/).length;
    };
    expect(fieldCount(noOwner.result.stdout.toString())).toBeLessThan(fieldCount(long.result.stdout.toString()));
    expect(fieldCount(noGroup.result.stdout.toString())).toBeLessThan(fieldCount(long.result.stdout.toString()));

    const quoted: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { quote: true },
      sb,
    );
    expect(quoted.result.stdout.toString()).toContain('"a.log"');
  });

  it("supports slash, version, extension and directory-first sorting", async () : Promise<void> => {
    const { root, sb }: { root: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "z.md"), "z");

    const slash: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { slash: true },
      sb,
    );
    expect(slash.result.stdout.toString()).toContain("dir/");

    const version: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { versionSort: true },
      sb,
    );
    const lines: string[] = version.result.stdout.toString().trim().split("\n");
    expect(lines.indexOf("v1.2")).toBeLessThan(lines.indexOf("v1.10"));
    expect(lines.indexOf("a1")).toBeLessThan(lines.indexOf("b1"));

    const extension: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { extensionSort: true },
      sb,
    );
    const extensionLines: string[] = extension.result.stdout.toString().trim().split("\n");
    expect(extensionLines.indexOf("z.md")).toBeLessThan(extensionLines.indexOf("b.txt"));

    const grouped: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { groupDirectoriesFirst: true },
      sb,
    );
    expect(grouped.result.stdout.toString().split("\n")[0]).toBe("dir");
  });

  it("supports timestamp styles and hide/ignore filters", async () : Promise<void> => {
    const { sb }: { root: string; sb: Sandbox; } = await setup();
    const longIso: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { long: true, timeStyle: "long-iso" },
      sb,
    );
    expect(longIso.result.stdout.toString()).toMatch(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/);

    const full: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { long: true, fullTime: true },
      sb,
    );
    expect(full.result.stdout.toString()).toMatch(/\+0000 /);

    const fullIso: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { long: true, timeStyle: "full-iso" },
      sb,
    );
    expect(fullIso.result.stdout.toString()).toMatch(/\+0000 /);

    const iso: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { long: true, timeStyle: "iso" },
      sb,
    );
    expect(iso.result.stdout.toString()).toMatch(/\d{2}-\d{2} \d{2}:\d{2}/);

    const locale: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { long: true, timeStyle: "locale" },
      sb,
    );
    expect(locale.result.stdout.toString()).toMatch(/[A-Z][a-z]{2} /);

    const hidden: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { hide: ["*.log"] },
      sb,
    );
    expect(hidden.result.stdout.toString()).not.toContain("a.log");

    const emptyPatterns: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { hide: [], ignore: [] },
      sb,
    );
    expect(emptyPatterns.result.stdout.toString()).toContain("a.log");

    const ignored: RunSpecResult<{ recursive?: boolean; reverse?: boolean; long?: boolean; directory?: boolean; paths?: string[]; path?: string; human?: boolean; all?: boolean; size?: boolean; almostAll?: boolean; inode?: boolean; classify?: boolean; numericIds?: boolean; noGroup?: boolean; noOwner?: boolean; slash?: boolean; quote?: boolean; versionSort?: boolean; extensionSort?: boolean; fullTime?: boolean; timeStyle?: "iso" | "full-iso" | "long-iso" | "locale"; hide?: string[]; ignore?: string[]; groupDirectoriesFirst?: boolean; sortBy?: "name" | "size" | "time" | "none"; onePerLine?: boolean; }> = await runSpec(
      lsTool,
      { ignore: ["*.txt"] },
      sb,
    );
    expect(ignored.result.stdout.toString()).not.toContain("b.txt");
  });
});
