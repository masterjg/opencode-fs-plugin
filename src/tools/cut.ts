import {
  boolField,
  closedObject,
  defineTool,
  mapLines,
  newlineResult,
  pathsField,
  readInputLines,
  textField,
  type TextLine,
} from '../core/text-tool.js';
import { ONE, ZERO } from '../core/numbers.js';
import { codePoints } from '../core/format.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { matchGroups } from '../core/regex-groups.js';
import type { Static } from '@sinclair/typebox';

const inputSchema = closedObject({
  bytes: textField('Byte list (`-b`).'),
  characters: textField('Character list (`-c`).'),
  complement: boolField('Select the complement (`--complement`).'),
  delimiter: textField('Input field delimiter (`-d`). Default: tab.'),
  fields: textField('Field list, e.g. 1,3-5 (`-f`).'),
  onlyDelimited: boolField('Print lines without the delimiter unchanged (`-s`).'),
  outputDelimiter: textField('Output field delimiter (`--output-delimiter`).'),
  paths: pathsField('Files to read. Omit to read stdin.'),
});

type CutMode = 'fields' | 'chars' | 'bytes';

/** Picks the selection mode and its field list. The order follows the tool's documented precedence: fields, then characters, then bytes. @param input - Tool input. @returns The chosen mode and its range expression. */
const selectMode = (input: DeepReadonly<Static<typeof inputSchema>>): { mode: CutMode; spec: string } => {
  if (typeof input.fields !== 'undefined') {
    return { mode: 'fields', spec: input.fields };
  }
  if (typeof input.characters !== 'undefined') {
    return { mode: 'chars', spec: input.characters };
  }
  if (typeof input.bytes !== 'undefined') {
    return { mode: 'bytes', spec: input.bytes };
  }
  throw new FsError('cut requires fields, characters, or bytes.', 'invalid');
};

/** Splits a line into character or byte units. @param text - Input line text. @param mode - Character or byte mode. @returns The selectable units. */
const unitsOf = (text: string, mode: CutMode): string[] => {
  if (mode === 'chars') {
    return codePoints(text);
  }
  return [...Buffer.from(text, 'utf8')].map((byte: number): string => String.fromCharCode(byte));
};

/** Resolves the inclusive end of one range. @param start - One-based range start. @param endText - End text when present. @returns The inclusive end, or infinity for an open range. */
const rangeEnd = (start: number, endText: string | undefined): number => {
  if (typeof endText === 'undefined') {
    return start;
  }
  if (endText === '') {
    return Number.POSITIVE_INFINITY;
  }
  return Number(endText);
};

/** Parses cut-style field or character ranges. @param value - Range expression. @returns Inclusive one-based ranges. */
const parseRangePart = (part: string, value: string): { end: number; start: number } => {
  const match: RegExpExecArray | null = (/^(?<start>\d+)(?:-(?<end>\d*))?$/u).exec(part);
  if (match === null) {
    throw new FsError(`Invalid field list: ${value}`, 'invalid');
  }
  const groups: Record<string, string> = matchGroups(match);
  const start: number = Number(groups.start);
  const end: number = rangeEnd(start, groups.end);
  if (start < ONE || end < start) {
    throw new FsError(`Invalid field range: ${part}`, 'invalid');
  }
  return { end, start };
};

const parseRanges = (value: string): { end: number; start: number }[] => {
  const ranges: { end: number; start: number }[] = [];
  for (const part of value.split(',')) {
    if (part.length === ZERO) {
      continue;
    }
    ranges.push(parseRangePart(part, value));
  }
  if (ranges.length === ZERO) {
    throw new FsError(`Invalid field list: ${value}`, 'invalid');
  }
  return ranges;
};

/** Filters units by the ranges and the complement flag. @param items - Selectable units. @param ranges - Selected ranges. @param complement - Whether to invert the selection. @returns The selected units. */
const select = (
  items: DeepReadonly<string[]>,
  ranges: DeepReadonly<{ end: number; start: number }[]>,
  complement: boolean,
): string[] => {
  const output: string[] = [];
  for (let index: number = 0; index < items.length; index += ONE) {
    const position: number = index + ONE;
    const selected: boolean = ranges.some(
      (range: DeepReadonly<{ end: number; start: number }>): boolean =>
        position >= range.start && position <= range.end,
    );
    const item: string | undefined = items[index];
    if (typeof item === 'string' && selected !== complement) {
      output.push(item);
    }
  }
  return output;
};

/** Cuts one line by fields, characters or bytes. @param text - Input line text. @param mode - Selection mode. @param input - Tool input. @param ranges - Parsed selection ranges. @returns The selected text. */
const cutFields = (
  text: string,
  input: DeepReadonly<Static<typeof inputSchema>>,
  ranges: DeepReadonly<{ end: number; start: number }[]>,
): string => {
  const delimiter: string = input.delimiter ?? '\t';
  if ((input.onlyDelimited ?? false) && !text.includes(delimiter)) {
    return text;
  }
  const fields: string[] = text.split(delimiter);
  return select(
    fields,
    ranges,
    input.complement ?? false,
  ).join(input.outputDelimiter ?? delimiter);
};

const cutLine = (
  text: string,
  mode: CutMode,
  input: DeepReadonly<Static<typeof inputSchema>>,
  ranges: DeepReadonly<{ end: number; start: number }[]>,
): string => {
  if (mode === 'fields') {
    return cutFields(
      text,
      input,
      ranges,
    );
  }
  return select(
    unitsOf(text, mode),
    ranges,
    input.complement ?? false,
  ).join('');
};

export const cutTool = defineTool(
  'filter',
  'cut',
  'Select fields, characters or bytes with Linux `cut` semantics (`-f`, `-c`, `-b`, `-d`, `--complement`, `--output-delimiter`, `-s`).',
  inputSchema,
  async (ctx, input, io) => {
    const { mode, spec }: { mode: CutMode; spec: string } = selectMode(input);
    const ranges: { end: number; start: number }[] = parseRanges(spec);
    const { stream } = await readInputLines(
      ctx,
      input.paths ?? [],
      io.stdin,
    );
    const rows: string[] = await mapLines(stream, (line: TextLine): string => cutLine(
      line.text,
      mode,
      input,
      ranges,
    ));
    return newlineResult(rows);
  },
);
