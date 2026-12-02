import { Type, type Static } from "@sinclair/typebox";
import type { TBoolean, TObject, TOptional } from "@sinclair/typebox";
import * as os from "node:os";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";

const Schema: TObject<{ kernel: TOptional<TBoolean>; nodename: TOptional<TBoolean>; release: TOptional<TBoolean>; version: TOptional<TBoolean>; machine: TOptional<TBoolean>; }> = Type.Object(
  {
    kernel: Type.Optional(Type.Boolean({ description: "Print the kernel name (`-s`)." })),
    nodename: Type.Optional(Type.Boolean({ description: "Print the hostname (`-n`)." })),
    release: Type.Optional(Type.Boolean({ description: "Print the kernel release (`-r`)." })),
    version: Type.Optional(Type.Boolean({ description: "Print the kernel version (`-v`)." })),
    machine: Type.Optional(Type.Boolean({ description: "Print the machine hardware name (`-m`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const unameTool: ToolSpec<Input> = {
  name: "uname",
  description: "Print system information (`-s`, `-n`, `-r`, `-v`, `-m`); default is all fields.",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { version?: boolean; kernel?: boolean; nodename?: boolean; release?: boolean; machine?: boolean; }) : Promise<ToolResult> {
    await ctx.permission.assertTrusted(["*"]);
    const selected: (boolean | undefined)[] = [
      input.kernel,
      input.nodename,
      input.release,
      input.version,
      input.machine,
    ];
    const all: boolean = selected.every((value: boolean | undefined) : boolean => value !== true);
    return textResult(`${values(input, all).join(" ")}\n`, {});
  },
};

/**
 * @param {Input} input
 * @param {boolean} all
 * @returns {string[]}
 */
function values(input: Input, all: boolean): string[] {
  const output: string[] = [];
  appendValue(
    output,
    all || input.kernel === true,
    os.type,
  );
  appendValue(
    output,
    all || input.nodename === true,
    os.hostname,
  );
  appendValue(
    output,
    all || input.release === true,
    os.release,
  );
  appendValue(
    output,
    all || input.version === true,
    os.version,
  );
  appendValue(
    output,
    all || input.machine === true,
    os.machine,
  );
  return output;
}

/**
 * @param {string[]} output
 * @param {boolean} enabled
 * @param {() => string} read
 */
function appendValue(output: string[], enabled: boolean, read: () => string): void {
  if (enabled) output.push(read());
}
