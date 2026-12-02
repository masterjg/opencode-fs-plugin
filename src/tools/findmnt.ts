import { Type } from "@sinclair/typebox";
import type { Static, TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import { closedObject, flagField, readTool, stringField } from "./cp.js";
import { fsFailure } from "./df.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ paths: TOptional<TArray<TString>>; fsType: TOptional<TString>; noHeader: TOptional<TBoolean>; }> = closedObject({ paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Only mounts containing these paths." })), fsType: stringField("Only this filesystem type."), noHeader: flagField("Omit the header row.") });
export const findmntTool: ToolSpec<Input> = readTool<Input>("findmnt", "List mounted filesystems from /proc/self/mountinfo with target, source, type, and options (`-T`, `-t`, `-n`).", Schema, async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  await ctx.permission.assertTrusted(["*"]);
  const text: string = await mountInfoText();
  const mounts: Mount[] = text.split("\n").filter(Boolean).map(parseMount);
  const filters: string[] = (input.paths ?? []).map((value: string): string => value.replace(/\/+$/, "") || "/");
  const rows: string[] = mounts
    .filter((mount: Mount): boolean => input.fsType === undefined || mount.fsType === input.fsType)
    .filter((mount: Mount): boolean => filters.length === 0 || filters.some((path: string): boolean =>
      mount.target === path ||
      mount.target === "/" ||
      path.startsWith(`${mount.target}/`) ||
      mount.target.startsWith(`${path}/`)))
    .map((mount: Mount): string => `${mount.target} ${mount.source} ${mount.fsType} ${mount.options}`);

  const header: string = "TARGET SOURCE FSTYPE OPTIONS";
  const lines: string[] = input.noHeader === true ? rows : [header, ...rows];
  return textResult(lines.length > 0 ? `${lines.join("\n")}\n` : "", { mounts: rows.length });
});

interface Mount { target: string; source: string; fsType: string; options: string; }

/**
 * Reads the mount table for the current process.
 *
 * @returns The mountinfo text.
 */
const mountInfoText = async (): Promise<string> =>
  fs.readFile("/proc/self/mountinfo", "utf8").catch(fsFailure);

/**
 * Parses one mountinfo line.
 *
 * @param line - One `/proc/self/mountinfo` line.
 * @returns The decoded mount record.
 */
export const parseMount = (line: string): Mount => {
  const fields: string[] = line.split(" ");
  const separator: number = fields.indexOf("-");
  /**
   * Decodes the octal escapes mountinfo uses for spaces and specials.
   *
   * @param value - Encoded mountinfo field.
   * @returns The decoded field.
   */
  const decode = (value: string): string =>
    value.replaceAll(/\\([0-7]{3})/g, (_match: string, octal: string): string =>
      String.fromCharCode(Number.parseInt(octal, 8)));
  return {
    target: decode(String(fields[4])),
    options: String(fields[5]),
    fsType: String(fields[separator + 1]),
    source: decode(String(fields[separator + 2])),
  };
};
