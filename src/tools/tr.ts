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
import { complement, expandSet } from './tr-sets.js';
import { ONE, ZERO } from '../core/numbers.js';
import { codePoints } from '../core/format.js';
import type { DeepReadonly } from '../core/readonly.js';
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

/**
 * Maps one character through the source and replacement sets.
 *
 * @param char - Character to map. @param source - Expanded source set. @param replacement - Expanded replacement set.
 * @returns The mapped character, or the original when unmapped.
 */
const mapChar = (char: string, source: DeepReadonly<string[]>, replacement: DeepReadonly<string[]>): string => {
  const index: number = source.indexOf(char);
  if (index < ZERO) {
    return char;
  }
  const mapped: string | undefined = replacement[Math.min(index, replacement.length - ONE)];
  return mapped ?? char;
};

/**
 * Applies the translate, delete and squeeze rules to one line.
 *
 * @param text - Input line text. @param source - Expanded source set. @param replacement - Expanded replacement set.
 * @param options - Active translate options. @returns The translated line.
 */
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
    const rows: string[] = await mapLines(stream, (line: TextLine): string => translateLine(
      line.text,
      source,
      replacement,
      options,
    ));
    return newlineResult(rows);
  },
);
