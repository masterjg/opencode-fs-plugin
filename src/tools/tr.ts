import { Type } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { codePoints } from "../core/format.js";
import { boolField, closedObject, defineTool, mapLines, newlineResult, pathsField, readInputLines, textField, type TextLine } from "../core/text-tool.js";

const Schema = closedObject({
  set1: Type.String({ description: "Source character set." }), set2: textField("Replacement character set."), delete: boolField("Delete characters in set1 (`-d`)."), squeeze: boolField("Squeeze repeated characters (`-s`)."), complement: boolField("Use the complement of set1 (`-c`)."), paths: pathsField("Files to read. Omit to read stdin."),
});

interface TranslateOptions {
  delete: boolean;
  squeeze: boolean;
}

export const trTool = defineTool("filter", "tr", "Translate or delete characters with Linux `tr` semantics (`-d`, `-s`, `-c`) and simple ranges/classes.", Schema, async (ctx, input, io) => {
  const source: string[] = input.complement === true ? complement(expandSet(input.set1)) : expandSet(input.set1);
  const replacement: string[] = input.set2 === undefined ? [] : expandSet(input.set2);
  const options: TranslateOptions = {
    delete: input.delete === true,
    squeeze: input.squeeze === true,
  };
  const { stream } = await readInputLines(ctx, input.paths ?? [], io.stdin);
  const rows: string[] = await mapLines(stream, (line: TextLine): string => translateLine(line.text, source, replacement, options));
  return newlineResult(rows);
});

/**
 * Applies the translate, delete and squeeze rules to one line.
 *
 * @param text - Input line text.
 * @param source - Expanded source set.
 * @param replacement - Expanded replacement set.
 * @param options - Active translate options.
 * @returns The translated line.
 */
function translateLine(text: string, source: string[], replacement: string[], options: TranslateOptions): string {
  let output: string = "";
  let previous: string = "";
  for (const char of codePoints(text)) {
    if (options.delete) {
      if (source.includes(char)) continue;
      output += char;
      continue;
    }
    const mapped: string = mapChar(char, source, replacement);
    if (options.squeeze && mapped === previous && source.includes(char)) continue;
    output += mapped;
    previous = mapped;
  }
  return output;
}

/**
 * Maps one character through the source and replacement sets.
 *
 * @param char - Character to map.
 * @param source - Expanded source set.
 * @param replacement - Expanded replacement set.
 * @returns The mapped character, or the original when unmapped.
 */
function mapChar(char: string, source: string[], replacement: string[]): string {
  const index: number = source.indexOf(char);
  if (index < 0) return char;
  const mapped: string | undefined = replacement[Math.min(index, replacement.length - 1)];
  return mapped ?? char;
}

/**
 * Expands a tr character set expression.
 *
 * @param value - Set expression.
 * @returns Expanded characters.
 */
function expandSet(value: string): string[] {
  const output: string[] = [];
  let index: number = 0;
  while (index < value.length) {
    index += expandAt(value, index, output);
  }
  return output;
}

/**
 * Expands the set element at one index and reports its source length.
 *
 * @param value - Set text being scanned.
 * @param index - Position of the next element.
 * @param output - Characters expanded so far.
 * @returns Source characters consumed by this element.
 */
function expandAt(value: string, index: number, output: string[]): number {
  const char: string = value.charAt(index);
  if (char === "\\") {
    output.push(escapeAt(value, index));
    return 2;
  }
  if (char === "[" && value[index + 1] === ":") {
    const end: number = value.indexOf(":]", index + 2);
    if (end < 0) throw new FsError("unterminated character class.", "invalid");
    output.push(...characterClass(value.slice(index + 2, end)));
    return end + 2 - index;
  }
  if (value[index + 1] === "-" && value[index + 2] !== undefined) {
    expandRange(Number(value.codePointAt(index)), Number(value.codePointAt(index + 2)), output);
    return 3;
  }
  output.push(char);
  return 1;
}

/**
 * Resolves the character behind one backslash escape.
 *
 * @param value - Set text containing the escape.
 * @param index - Position of the backslash.
 * @returns The escaped character.
 */
function escapeAt(value: string, index: number): string {
  const next: string | undefined = value[index + 1];
  if (next === undefined) throw new FsError("trailing escape in set.", "invalid");
  return next === "n" ? "\n" : next === "t" ? "\t" : next === "r" ? "\r" : next;
}

/**
 * Appends a code point range to the expanded set.
 *
 * @param start - First code point.
 * @param end - Last code point.
 * @param output - Characters expanded so far.
 * @returns Nothing; the range is appended.
 */
function expandRange(start: number, end: number, output: string[]): void {
  if (end < start) throw new FsError("invalid set range.", "invalid");
  for (let code: number = start; code <= end; code++) output.push(String.fromCodePoint(code));
}

/**
 * Expands one named character class.
 *
 * @param name - Class name between the colon markers.
 * @returns The class characters.
 */
function characterClass(name: string): string[] {
  const ranges: Record<string, [number, number]> = {
    alpha: [65, 122],
    digit: [48, 57],
    upper: [65, 90],
    lower: [97, 122],
    space: [9, 32],
  };
  const range: [number, number] | undefined = ranges[name];
  if (range === undefined) throw new FsError(`Unknown character class: ${name}`, "invalid");
  const output: string[] = [];
  for (let code: number = range[0]; code <= range[1]; code++) {
    if (name === "alpha" && code > 90 && code < 97) continue;
    output.push(String.fromCharCode(code));
  }
  return output;
}

/**
 * Builds the 8-bit set complement.
 *
 * @param set - Expanded source set.
 * @returns Characters outside the set.
 */
function complement(set: string[]): string[] {
  const output: string[] = [];
  for (let code: number = 0; code < 256; code++) {
    const char: string = String.fromCharCode(code);
    if (!set.includes(char)) output.push(char);
  }
  return output;
}
