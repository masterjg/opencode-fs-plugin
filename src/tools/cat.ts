/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { pathsFrom } from "../core/aliases.js";
import { collect, inputStream, lines } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; path: TOptional<TString>; number: TOptional<TBoolean>; numberNonBlank: TOptional<TBoolean>; squeezeBlank: TOptional<TBoolean>; showEnds: TOptional<TBoolean>; showTabs: TOptional<TBoolean>; showNonPrinting: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to concatenate. Omit to read stdin." })),
    path: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `paths`." })),
    number: Type.Optional(Type.Boolean({ description: "Number all output lines (`-n`)." })),
    numberNonBlank: Type.Optional(Type.Boolean({ description: "Number only non-blank lines (`-b`)." })),
    squeezeBlank: Type.Optional(Type.Boolean({ description: "Collapse repeated blank lines (`-s`)." })),
    showEnds: Type.Optional(Type.Boolean({ description: "Show line ends as `$` (`-E`)." })),
    showTabs: Type.Optional(Type.Boolean({ description: "Show tabs as `^I` (`-T`)." })),
    showNonPrinting: Type.Optional(Type.Boolean({ description: "Show non-printing characters (`-v`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const catTool: ToolSpec<Input> = {
  name: "cat",
  description:
    "Concatenate files or stdin with Linux `cat` semantics (`-n`, `-b`, `-s`, `-E`, `-T`, `-A`, `-v`).",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: { number?: boolean; paths?: string[]; path?: string; numberNonBlank?: boolean; squeezeBlank?: boolean; showEnds?: boolean; showTabs?: boolean; showNonPrinting?: boolean; }, io: IO) : Promise<ToolResult> {
    const paths: string[] = pathsFrom(input) ?? [];
    const targets: { requested: string; full: string; }[] = await resolvePaths(ctx, paths);
    const stream: AsyncGenerator<Buffer<ArrayBufferLike>, void, unknown> = inputStream(targets.map((entry: { requested: string; full: string; }) : string => entry.full), io.stdin);
    if (
      input.number !== true &&
      input.numberNonBlank !== true &&
      input.squeezeBlank !== true &&
      input.showEnds !== true &&
      input.showTabs !== true &&
      input.showNonPrinting !== true
    ) {
      return { stdout: await collect(stream), exitCode: 0, metadata: { paths } };
    }

    const output: string[] = [];
    let number: number = 0;
    let blank: boolean = false;
    for await (const line of (((lines(stream) as unknown as AsyncIterable<{ text: string; newline: boolean; }>) as unknown as AsyncIterable<{ text: string; newline: boolean; }>) as unknown as AsyncIterable<{ text: string; newline: boolean; }>)) {
      if (input.squeezeBlank === true && line.text === "") {
        if (blank) continue;
        blank = true;
      } else {
        blank = false;
      }
      let text: string = line.text;
      if (input.showTabs === true || input.showNonPrinting === true) text = text.replaceAll("\t", "^I");
      if (input.showNonPrinting === true) text = visible(text);
      if (input.showEnds === true) text += "$";
      if ((input.number === true || input.numberNonBlank === true) && (input.numberNonBlank !== true || text.length > 0)) {
        number++;
        text = `${String(number).padStart(6)}  ${text}`;
      }
      output.push(text + (line.newline ? "\n" : ""));
    }
    return textResult(output.join(""), { paths });
  },
};

async function resolvePaths(
  ctx: Parameters<ToolSpec<Input>["run"]>[0],
  paths: readonly string[],
): Promise<Array<{ requested: string; full: string }>> {
  const targets: Array<{ requested: string; full: string; target: ResolvedTarget }> = [];
  for (const requested of (((paths as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
    const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    targets.push({ requested, full: target.full, target });
  }
  await ctx.permission.assert(targets.map(({ target }: { requested: string; full: string; target: ResolvedTarget; }) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
  return targets;
}

function visible(text: string): string {
  // eslint-disable-next-line no-control-regex -- `cat -v` renders control bytes by definition
  return text.replaceAll(/[\x00-\x08\x0b-\x1f\x7f]/g, (char: string) : string => {
    const code: number = char.charCodeAt(0);
    return `^${String.fromCharCode(code === 127 ? 63 : code + 64)}`;
  });
}
