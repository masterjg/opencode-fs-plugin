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
    const stream: AsyncGenerator<Buffer> = inputStream(targets.map((entry: { requested: string; full: string; }) : string => entry.full), io.stdin);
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

/**
 * @param {RunContext} ctx
 * @param {readonly string[]} paths
 * @returns {Promise<{ requested: string; full: string }[]>}
 */
async function resolvePaths(
  ctx: RunContext,
  paths: readonly string[],
): Promise<{ requested: string; full: string }[]> {
  const targets: { requested: string; full: string; target: ResolvedTarget }[] = [];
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

/**
 * @param {CatOptions} options
 * @returns {boolean}
 */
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

/**
 * @param {AsyncIterable<Buffer>} stream
 * @param {CatOptions} options
 * @returns {Promise<string>}
 */
async function renderLines(stream: AsyncIterable<Buffer>, options: CatOptions): Promise<string> {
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

/**
 * @param {string} text
 * @param {CatOptions} options
 * @returns {string}
 */
function decorate(text: string, options: CatOptions): string {
  let result: string = text;
  if (options.showTabs === true || options.showNonPrinting === true) result = result.replaceAll("\t", "^I");
  if (options.showNonPrinting === true) result = visible(result);
  if (options.showEnds === true) result = `${result}$`;
  return result;
}

/**
 * @param {string} text
 * @param {CatOptions} options
 * @returns {boolean}
 */
function shouldNumber(text: string, options: CatOptions): boolean {
  if (options.number !== true && options.numberNonBlank !== true) return false;
  return options.numberNonBlank !== true || text.length > 0;
}

/**
 * @param {string} text
 * @param {number} count
 * @returns {string}
 */
function numbered(text: string, count: number): string {
  return `${String(count).padStart(6)}  ${text}`;
}

/**
 * @param {string} text
 * @param {boolean} newline
 * @returns {string}
 */
function finishLine(text: string, newline: boolean): string {
  return text + (newline ? "\n" : "");
}

/**
 * @param {number} code
 * @returns {boolean}
 */
function isNonPrinting(code: number): boolean {
  return code <= 0x08 || (code >= 0x0b && code <= 0x1f) || code === 0x7f;
}

/**
 * @param {string} text
 * @returns {string}
 */
function visible(text: string): string {
  let result: string = "";
  for (let index: number = 0; index < text.length; index++) {
    const code: number = text.charCodeAt(index);
    if (!isNonPrinting(code)) {
      result += text.charAt(index);
      continue;
    }
    result += `^${String.fromCharCode(code === 127 ? 63 : code + 64)}`;
  }
  return result;
}
