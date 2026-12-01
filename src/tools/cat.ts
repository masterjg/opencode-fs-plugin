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

interface CatOptions {
  readonly number?: boolean;
  readonly numberNonBlank?: boolean;
  readonly squeezeBlank?: boolean;
  readonly showEnds?: boolean;
  readonly showTabs?: boolean;
  readonly showNonPrinting?: boolean;
}

interface Line {
  readonly text: string;
  readonly newline: boolean;
}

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
    if (!hasFormatting(input)) {
      return {
        stdout: await collect(stream),
        exitCode: 0,
        metadata: { paths },
      };
    }
    return textResult(await renderLines(stream, input), { paths });
  },
};

async function resolvePaths(
  ctx: RunContext,
  paths: readonly string[],
): Promise<Array<{ requested: string; full: string }>> {
  const targets: Array<{ requested: string; full: string; target: ResolvedTarget }> = [];
  for (const requested of paths) {
    const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    targets.push({
      requested,
      full: target.full,
      target,
    });
  }
  await ctx.permission.assert(targets.map(({ target }: { requested: string; full: string; target: ResolvedTarget; }) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
  return targets;
}

function hasFormatting(options: CatOptions): boolean {
  return (
    options.number === true ||
    options.numberNonBlank === true ||
    options.squeezeBlank === true ||
    options.showEnds === true ||
    options.showTabs === true ||
    options.showNonPrinting === true
  );
}

async function renderLines(stream: AsyncIterable<Buffer<ArrayBufferLike>>, options: CatOptions): Promise<string> {
  const output: string[] = [];
  let count: number = 0;
  let blank: boolean = false;
  const lineStream: AsyncIterable<Line> = lines(stream);
  for await (const line of lineStream) {
    const squeezed: boolean = options.squeezeBlank === true && line.text === "";
    const repeated: boolean = squeezed && blank;
    blank = squeezed;
    if (repeated) continue;
    let text: string = decorate(line.text, options);
    if (shouldNumber(text, options)) {
      count += 1;
      text = numbered(text, count);
    }
    output.push(finishLine(text, line.newline));
  }
  return output.join("");
}

function decorate(text: string, options: CatOptions): string {
  let result: string = text;
  if (options.showTabs === true || options.showNonPrinting === true) result = result.replaceAll("\t", "^I");
  if (options.showNonPrinting === true) result = visible(result);
  if (options.showEnds === true) result = `${result}$`;
  return result;
}

function shouldNumber(text: string, options: CatOptions): boolean {
  if (options.number !== true && options.numberNonBlank !== true) return false;
  return options.numberNonBlank !== true || text.length > 0;
}

function numbered(text: string, count: number): string {
  return `${String(count).padStart(6)}  ${text}`;
}

function finishLine(text: string, newline: boolean): string {
  return text + (newline ? "\n" : "");
}

function visible(text: string): string {
  // eslint-disable-next-line no-control-regex -- `cat -v` renders control bytes by definition
  return text.replaceAll(/[\x00-\x08\x0b-\x1f\x7f]/g, (char: string) : string => {
    const code: number = char.charCodeAt(0);
    return `^${String.fromCharCode(code === 127 ? 63 : code + 64)}`;
  });
}
