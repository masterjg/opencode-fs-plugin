import type { Static, TBoolean, TObject, TOptional } from "@sinclair/typebox";
import * as os from "node:os";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import { closedObject, flagField, readTool } from "./cp.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ kernel: TOptional<TBoolean>; nodename: TOptional<TBoolean>; release: TOptional<TBoolean>; version: TOptional<TBoolean>; machine: TOptional<TBoolean>; }> = closedObject({ kernel: flagField("Print the kernel name (`-s`)."), nodename: flagField("Print the hostname (`-n`)."), release: flagField("Print the kernel release (`-r`)."), version: flagField("Print the kernel version (`-v`)."), machine: flagField("Print the machine hardware name (`-m`).") });
export const unameTool: ToolSpec<Input> = readTool<Input>("uname", "Print system information (`-s`, `-n`, `-r`, `-v`, `-m`); default is all fields.", Schema, async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  await ctx.permission.assertTrusted(["*"]);
  const all: boolean = COLUMNS.every((column: UnameColumn): boolean => input[column.flag] !== true);
  return textResult(`${values(input, all).join(" ")}\n`, {});
});

interface UnameColumn { flag: keyof Input; read: () => string; }

/** Columns in `uname` output order. */
const COLUMNS: readonly UnameColumn[] = [
  { flag: "kernel", read: os.type }, { flag: "nodename", read: os.hostname },
  { flag: "release", read: os.release }, { flag: "version", read: os.version },
  { flag: "machine", read: os.machine },
];

/**
 * Reads the enabled columns.
 *
 * @param input - Validated tool input.
 * @param all - Whether every column is enabled.
 * @returns Enabled column values in output order.
 */
const values = (input: Input, all: boolean): string[] => COLUMNS
  .filter((column: UnameColumn): boolean => all || input[column.flag] === true)
  .map((column: UnameColumn): string => column.read());
