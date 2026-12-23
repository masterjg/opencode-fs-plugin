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
import {
  BYTE_COUNT,
  NINE,
  NUMBER_122,
  NUMBER_32,
  NUMBER_48,
  NUMBER_57,
  NUMBER_65,
  NUMBER_90,
  NUMBER_97,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { codePoints } from '../core/format.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { typebox } from '../core/typebox.js';
const inputSchema = closedObject({
  complement: boolField('Use the complement of set1 (`-c`).'),
  delete: boolField('Delete characters in set1 (`-d`).'),
  paths: pathsField('Files to read. Omit to read stdin.'),
  set1: typebox.string({ description: 'Source character set.' }),
  set2: textField('Replacement character set.'),
  squeeze: boolField('Squeeze repeated characters (`-s`).'),
});
interface TranslateOptions {
  delete: boolean;
  squeeze: boolean;
}

/** Maps one character through the source and replacement sets. @param char - Character to map. @param source - Expanded source set. @param replacement - Expanded replacement set. @returns The mapped character, or the original when unmapped. */
const mapChar = (char: string, source: DeepReadonly<string[]>, replacement: DeepReadonly<string[]>): string => {
  const index: number = source.indexOf(char);
  if (index < ZERO) {
    return char;
  }
  const mapped: string | undefined = replacement[Math.min(index, replacement.length - ONE)];
  return mapped ?? char;
};

/** Applies the translate, delete and squeeze rules to one line. @param text - Input line text. @param source - Expanded source set. @param replacement - Expanded replacement set. @param options - Active translate options. @returns The translated line. */
const translateLine = (
  text: string,
  source: DeepReadonly<string[]>,
  replacement: DeepReadonly<string[]>,
  options: DeepReadonly<TranslateOptions>,
): string => {
  let output: string = '';
  let previous: string = '';
  for (const char of codePoints(text)) {
    if (options.delete) {
      if (source.includes(char)) {
        continue;
      }
      output += char;
      continue;
    }
    const mapped: string = mapChar(
      char,
      source,
      replacement,
    );
    if (options.squeeze && mapped === previous && source.includes(char)) {
      continue;
    }
    output += mapped;
    previous = mapped;
  }
  return output;
};

/** Resolves the character behind one backslash escape. @param value - Set text containing the escape. @param index - Position of the backslash. @returns The escaped character. */
const escapeAt = (value: string, index: number): string => {
  const next: string | undefined = value[index + ONE];
  if (typeof next === 'undefined') {
    throw new FsError('trailing escape in set.', 'invalid');
  }
  if (next === 'n') {
    return '\n';
  }
  if (next === 't') {
    return '\t';
  }
  if (next === 'r') {
    return '\r';
  }
  return next;
};

/** Builds a code point range for the expanded set. @param start - First code point. @param end - Last code point. @returns The characters in the range. */
const expandRange = (start: number, end: number): string[] => {
  if (end < start) {
    throw new FsError('invalid set range.', 'invalid');
  }
  const output: string[] = [];
  for (let code: number = start; code <= end; code += ONE) {
    output.push(String.fromCodePoint(code));
  }
  return output;
};

/** Expands one named character class. @param name - Class name between the colon markers. @returns The class characters. */
const characterClass = (name: string): string[] => {
  const ranges: Record<string, [number, number]> = {
    alpha: [NUMBER_65, NUMBER_122],
    digit: [NUMBER_48, NUMBER_57],
    lower: [NUMBER_97, NUMBER_122],
    space: [NINE, NUMBER_32],
    upper: [NUMBER_65, NUMBER_90],
  };
  const range: [number, number] | undefined = ranges[name];
  if (typeof range === 'undefined') {
    throw new FsError(`Unknown character class: ${name}`, 'invalid');
  }
  const output: string[] = [];
  for (let code: number = range[ZERO]; code <= range[ONE]; code += ONE) {
    if (name === 'alpha' && code > NUMBER_90 && code < NUMBER_97) {
      continue;
    }
    output.push(String.fromCharCode(code));
  }
  return output;
};

/** Expands the set element at one index and reports its source length. @param value - Set text being scanned. @param index - Position of the next element. @returns Expanded characters and source characters consumed. */
const expandAt = (value: string, index: number): { readonly chars: string[]; readonly consumed: number } => {
  const char: string = value.charAt(index);
  if (char === '\\') {
    return { chars: [escapeAt(value, index)], consumed: TWO };
  }
  if (char === '[' && value[index + ONE] === ':') {
    const end: number = value.indexOf(':]', index + TWO);
    if (end < ZERO) {
      throw new FsError('unterminated character class.', 'invalid');
    }
    return { chars: characterClass(value.slice(index + TWO, end)), consumed: end + TWO - index };
  }
  if (value[index + ONE] === '-' && typeof value[index + TWO] !== 'undefined') {
    return {
      chars: expandRange(Number(value.codePointAt(index)), Number(value.codePointAt(index + TWO))),
      consumed: THREE,
    };
  }
  return { chars: [char], consumed: ONE };
};

/** Expands a tr character set expression. @param value - Set expression. @returns Expanded characters. */
const expandSet = (value: string): string[] => {
  const output: string[] = [];
  let index: number = 0;
  while (index < value.length) {
    const element: { readonly chars: string[]; readonly consumed: number } = expandAt(value, index);
    output.push(...element.chars);
    index += element.consumed;
  }
  return output;
};

/** Builds the 8-bit set complement. @param set - Expanded source set. @returns Characters outside the set. */
const complement = (set: DeepReadonly<string[]>): string[] => {
  const output: string[] = [];
  for (let code: number = 0; code < BYTE_COUNT; code += ONE) {
    const char: string = String.fromCharCode(code);
    if (!set.includes(char)) {
      output.push(char);
    }
  }
  return output;
};
export const trTool = defineTool(
  'filter',
  'tr',
  'Translate or delete characters with Linux `tr` semantics (`-d`, `-s`, `-c`) and simple ranges/classes.',
  inputSchema,
  async (ctx, input, io) => {
    const source: string[] = input.complement ?? false ? complement(expandSet(input.set1)) : expandSet(input.set1);
    const replacement: string[] = typeof input.set2 === 'undefined' ? [] : expandSet(input.set2);
    const options: TranslateOptions = {
      delete: input.delete ?? false,
      squeeze: input.squeeze ?? false,
    };
    const { stream } = await readInputLines(
      ctx,
      input.paths ?? [],
      io.stdin,
    );
    const rows: string[] = await mapLines(stream, (line: TextLine): string =>
      translateLine(
        line.text,
        source,
        replacement,
        options,
      ));
    return newlineResult(rows);
  },
);
