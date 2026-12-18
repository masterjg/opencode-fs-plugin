import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { Sandbox } from "../../src/core/sandbox.js";
import { statTool } from "../../src/tools/stat.js";
import { makeSandbox, runSpec, type RunSpecResult } from "../helpers.js";

interface StatInput { paths?: readonly string[]; path?: string; follow?: boolean; format?: string; terse?: boolean; filesystem?: boolean; }

interface Fixture { readonly root: string; readonly sb: Sandbox; }
interface BaseRow { readonly name: string; }
interface TokenRow extends BaseRow { readonly kind: "tokens"; readonly format: string; }
interface EscapeRow extends BaseRow { readonly kind: "escape"; readonly format: string; readonly expected: string; }
interface TerseRow extends BaseRow { readonly kind: "terse"; readonly fields: number; }
type Row = TokenRow | EscapeRow | TerseRow;

describe("stat parity tokens", () : void => {
  const rows: Row[] = [
    { kind: "tokens", name: "formats mount point, raw mode, device and birth-time tokens", format: "%n|%m|%r|%f|%w|%W|%C|%L" },
    { kind: "escape", name: "decodes escapes in the format string", format: "x\\ty\\", expected: "x\ty\\" },
    { kind: "escape", name: "keeps unknown escapes literal", format: "x\\qy", expected: "x\\qy" },
    { kind: "terse", name: "supports terse output", fields: 15 },
  ];
  it.each(rows)("$name", async (row: Row) : Promise<void> => {
    const made: Fixture = await makeSandbox("fs-stat-parity-");
    const target: string = path.join(made.root, "a");
    await fs.writeFile(target, "hello");
    if (row.kind === "tokens") {
      const result: RunSpecResult<StatInput> = await runSpec(statTool, { paths: ["a", "a"], format: row.format }, made.sb);
      const text: string = result.result.stdout.toString();
      expect(text).toContain(target);
      expect(text).toContain("|?|");
      expect(text.split("\n")).toHaveLength(2);
    } else if (row.kind === "escape") {
      const result: RunSpecResult<StatInput> = await runSpec(statTool, { paths: ["a"], format: row.format }, made.sb);
      expect(result.result.stdout.toString()).toBe(row.expected);
    } else {
      const result: RunSpecResult<StatInput> = await runSpec(statTool, { paths: ["a"], terse: true }, made.sb);
      const fields: string[] = result.result.stdout.toString().trim().split(" ");
      expect(fields[0]).toBe("a");
      expect(fields.length).toBe(row.fields);
    }
  });
});
