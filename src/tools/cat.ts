import {
  anyTrue,
  boolField,
  closedObject,
  defineTool,
  openInput,
  pathsField,
  textField,
  type TextLine,
} from '../core/text-tool.js';
import { collect, lines } from '../core/stream.js';
import {
  HEX_08,
  HEX_0B,
  HEX_1F,
  HEX_7F,
} from '../core/numbers-base.js';
import {
  NUMBER_127,
  NUMBER_63,
  NUMBER_64,
  ONE,
  SIX,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { pathsFrom } from '../core/aliases.js';
import type { Static } from '@sinclair/typebox';
import { textResult } from '../core/types.js';

const FORMAT_FLAGS: readonly (keyof Static<typeof inputSchema>)[] = [
  'number',
  'numberNonBlank',
  'squeezeBlank',
  'showEnds',
  'showTabs',
  'showNonPrinting',
];

const inputSchema = closedObject({
  number: boolField('Number all output lines (`-n`).'),
  numberNonBlank: boolField('Number only non-blank lines (`-b`).'),
  path: textField('Alias for a single element of `paths`.', ONE),
  paths: pathsField('Files to concatenate. Omit to read stdin.'),
  showEnds: boolField('Show line ends as `$` (`-E`).'),
  showNonPrinting: boolField('Show non-printing characters (`-v`).'),
  showTabs: boolField('Show tabs as `^I` (`-T`).'),
  squeezeBlank: boolField('Collapse repeated blank lines (`-s`).'),
});

/**
 * Tests whether any output formatting option is enabled.
 *
 * @param options - Tool input.
 * @returns True when at least one formatting flag is set.
 */
const hasFormatting = (options: DeepReadonly<Static<typeof inputSchema>>): boolean => anyTrue(options, FORMAT_FLAGS);

/**
 * Decides whether the current line receives a number.
 *
 * @param text - Decorated line text.
 * @param options - Tool input.
 * @returns True when the line is numbered.
 */
const shouldNumber = (text: string, options: DeepReadonly<Static<typeof inputSchema>>): boolean => {
  if (!(options.number ?? false) && !(options.numberNonBlank ?? false)) {
    return false;
  }
  return !(options.numberNonBlank ?? false) || text.length > ZERO;
};

/**
 * Prefixes one line with its right-aligned number.
 *
 * @param text - Line text.
 * @param count - Current line number.
 * @returns The numbered line.
 */
const numbered = (text: string, count: number): string => `${String(count).padStart(SIX)}  ${text}`;

/**
 * Tests whether a code unit is non-printing under `cat -v`.
 *
 * @param code - Character code.
 * @returns True for control characters.
 */
const isNonPrinting = (code: number): boolean => {
  const inRange: boolean = code >= HEX_0B && code <= HEX_1F;
  return code <= HEX_08 || inRange || code === HEX_7F;
};

/** Replaces non-printing characters with their caret notation. @param text - Line text. @returns The visible text. */
const visible = (text: string): string => {
  let result: string = '';
  for (let index: number = 0; index < text.length; index += ONE) {
    const code: number = text.charCodeAt(index);
    if (!isNonPrinting(code)) {
      result += text.charAt(index);
      continue;
    }
    result += `^${String.fromCharCode(code === NUMBER_127 ? NUMBER_63 : code + NUMBER_64)}`;
  }
  return result;
};

/**
 * Applies the visible-character markers to one line.
 *
 * @param text - Line text.
 * @param options - Tool input.
 * @returns The decorated line.
 */
const decorate = (text: string, options: DeepReadonly<Static<typeof inputSchema>>): string => {
  let result: string = text;
  if (options.showTabs ?? false) {
    result = result.replaceAll('\t', '^I');
  }
  if (options.showNonPrinting ?? false) {
    result = visible(result);
  }
  return result;
};

/**
 * Applies visible-character markers and the end-of-line marker.
 *
 * @param text - Line text.
 * @param newline - Whether the line ended with a newline.
 * @param options - Tool input.
 * @returns The decorated line.
 */
const decorateLine = (text: string, newline: boolean, options: DeepReadonly<Static<typeof inputSchema>>): string => {
  const decorated: string = decorate(text, options);
  return newline && (options.showEnds ?? false) ? `${decorated}$` : decorated;
};

/**
 * Renders the input lines with numbering and visible-character markers.
 *
 * @param stream - Input bytes.
 * @param options - Tool input.
 * @returns The formatted text.
 */
const renderLines = async (
  stream: DeepReadonly<AsyncIterable<Buffer>>,
  options: DeepReadonly<Static<typeof inputSchema>>,
): Promise<string> => {
  const output: string[] = [];
  let count: number = 0;
  let blank: boolean = false;

  /** Updates the repeated-blank state and reports whether to skip the line. */
  const skipLine = (line: TextLine): boolean => {
    const squeezed: boolean = (options.squeezeBlank ?? false) && line.text === '';
    const repeated: boolean = squeezed && blank;
    blank = squeezed;
    return repeated;
  };
  for await (const line of lines(stream)) {
    if (skipLine(line)) {
      continue;
    }
    let text: string = decorateLine(
      line.text,
      line.newline,
      options,
    );
    if (shouldNumber(line.text, options)) {
      count += ONE;
      text = numbered(text, count);
    }
    output.push(text + (line.newline ? '\n' : ''));
  }
  return output.join('');
};
export const catTool = defineTool(
  'source',
  'cat',
  'Concatenate files or stdin with Linux `cat` semantics (`-n`, `-b`, `-s`, `-E`, `-T`, `-A`, `-v`).',
  inputSchema,
  async (ctx, input, io) => {
    const paths: string[] = pathsFrom(input) ?? [];
    const { stream } = await openInput(
      ctx,
      paths,
      io.stdin,
    );
    if (!hasFormatting(input)) {
      return {
        exitCode: ZERO,
        metadata: { paths },
        stdout: await collect(stream),
      };
    }
    return textResult(await renderLines(stream, input), { paths });
  },
);
