import { type Static } from "@sinclair/typebox";
import { pathsFrom } from "../core/aliases.js";
import { collect, lines } from "../core/stream.js";
import { anyTrue, boolField, closedObject, defineTool, openInput, pathsField, textField, type TextLine } from "../core/text-tool.js";
import { textResult } from "../core/types.js";

const FORMAT_FLAGS: readonly (keyof Static<typeof Schema>)[] = ["number", "numberNonBlank", "squeezeBlank", "showEnds", "showTabs", "showNonPrinting"];

const Schema = closedObject({
  number: boolField("Number all output lines (`-n`)."), numberNonBlank: boolField("Number only non-blank lines (`-b`)."), squeezeBlank: boolField("Collapse repeated blank lines (`-s`)."), showEnds: boolField("Show line ends as `$` (`-E`)."), showTabs: boolField("Show tabs as `^I` (`-T`)."), showNonPrinting: boolField("Show non-printing characters (`-v`)."), path: textField("Alias for a single element of `paths`.", 1), paths: pathsField("Files to concatenate. Omit to read stdin."),
});
export const catTool = defineTool("source", "cat", "Concatenate files or stdin with Linux `cat` semantics (`-n`, `-b`, `-s`, `-E`, `-T`, `-A`, `-v`).", Schema, async (ctx, input, io) => {
  const paths: string[] = pathsFrom(input) ?? [];
  const { stream } = await openInput(ctx, paths, io.stdin);
  if (!hasFormatting(input)) {
    return {
      stdout: await collect(stream),
      exitCode: 0,
      metadata: { paths },
    };
  }
  return textResult(await renderLines(stream, input), { paths });
});

/**
 * Tests whether any output formatting option is enabled.
 *
 * @param options - Tool input.
 * @returns True when at least one formatting flag is set.
 */
function hasFormatting(options: Static<typeof Schema>): boolean {
  return anyTrue(options, FORMAT_FLAGS);
}

/**
 * Renders the input lines with numbering and visible-character markers.
 *
 * @param stream - Input bytes.
 * @param options - Tool input.
 * @returns The formatted text.
 */
async function renderLines(stream: AsyncIterable<Buffer>, options: Static<typeof Schema>): Promise<string> {
  const output: string[] = [];
  let count: number = 0;
  let blank: boolean = false;
  const lineStream: AsyncIterable<TextLine> = lines(stream);
  for await (const line of lineStream) {
    const squeezed: boolean = options.squeezeBlank === true && line.text === "";
    const repeated: boolean = squeezed && blank;
    blank = squeezed;
    if (repeated) continue;
    let text: string = decorateLine(line.text, line.newline, options);
    if (shouldNumber(line.text, options)) {
      count += 1;
      text = numbered(text, count);
    }
    output.push(text + (line.newline ? "\n" : ""));
  }
  return output.join("");
}

/**
 * Applies visible-character markers and the end-of-line marker.
 *
 * @param text - Line text.
 * @param newline - Whether the line ended with a newline.
 * @param options - Tool input.
 * @returns The decorated line.
 */
function decorateLine(text: string, newline: boolean, options: Static<typeof Schema>): string {
  const decorated: string = decorate(text, options);
  return newline && options.showEnds === true ? `${decorated}$` : decorated;
}

/**
 * Applies the visible-character markers to one line.
 *
 * @param text - Line text.
 * @param options - Tool input.
 * @returns The decorated line.
 */
function decorate(text: string, options: Static<typeof Schema>): string {
  let result: string = text;
  if (options.showTabs === true) result = result.replaceAll("\t", "^I");
  if (options.showNonPrinting === true) result = visible(result);
  return result;
}

/**
 * Decides whether the current line receives a number.
 *
 * @param text - Decorated line text.
 * @param options - Tool input.
 * @returns True when the line is numbered.
 */
function shouldNumber(text: string, options: Static<typeof Schema>): boolean {
  if (options.number !== true && options.numberNonBlank !== true) return false;
  return options.numberNonBlank !== true || text.length > 0;
}

/**
 * Prefixes one line with its right-aligned number.
 *
 * @param text - Line text.
 * @param count - Current line number.
 * @returns The numbered line.
 */
function numbered(text: string, count: number): string {
  return `${String(count).padStart(6)}  ${text}`;
}

/**
 * Tests whether a code unit is non-printing under `cat -v`.
 *
 * @param code - Character code.
 * @returns True for control characters.
 */
function isNonPrinting(code: number): boolean {
  return code <= 0x08 || (code >= 0x0b && code <= 0x1f) || code === 0x7f;
}

/**
 * Replaces non-printing characters with their caret notation.
 *
 * @param text - Line text.
 * @returns The visible text.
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
