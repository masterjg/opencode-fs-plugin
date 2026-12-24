import {
  anyTrue,
  openInput,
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
import {
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { catInputSchema } from './cat-schema-data.js';
import { pathsFrom } from '../core/aliases.js';
import type { Ro } from '../core/readonly.js';
import { sourceTool } from '../core/tool-spec.js';
import type { Static } from '@sinclair/typebox';

const FORMAT_FLAGS: readonly (keyof InputSchemaInput)[] = [
  'number',
  'numberNonBlank',
  'squeezeBlank',
  'showEnds',
  'showTabs',
  'showNonPrinting',
];
type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = catInputSchema;
const hasFormatting = (options: Ro<InputSchemaInput>): boolean => anyTrue(options, FORMAT_FLAGS);
const shouldNumber = (text: string, options: Ro<InputSchemaInput>): boolean => {
  if (!(options.number ?? false) && !(options.numberNonBlank ?? false)) {
    return false;
  }
  return !(options.numberNonBlank ?? false) || text.length > ZERO;
};
const numbered = (text: string, count: number): string => `${String(count).padStart(SIX)}  ${text}`;
const isNonPrinting = (code: number): boolean => {
  const inRange: boolean = code >= HEX_0B && code <= HEX_1F;
  return code <= HEX_08 || inRange || code === HEX_7F;
};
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
const decorate = (text: string, options: Ro<InputSchemaInput>): string => {
  let result: string = text;
  if (options.showTabs ?? false) {
    result = result.replaceAll('\t', '^I');
  }
  if (options.showNonPrinting ?? false) {
    result = visible(result);
  }
  return result;
};
const decorateLine = (text: string, newline: boolean, options: Ro<InputSchemaInput>): string => {
  const decorated: string = decorate(text, options);
  return newline && (options.showEnds ?? false) ? `${decorated}$` : decorated;
};
const renderLines = async (stream: Ro<AsyncIterable<Buffer>>, options: Ro<InputSchemaInput>): Promise<string> => {
  const output: string[] = [];
  let count: number = 0;
  let blank: boolean = false;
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
export const catTool: ToolSpec<InputSchemaInput> = sourceTool<InputSchemaInput>(
  'cat',
  'Concatenate files or stdin with Linux `cat` semantics (`-n`, `-b`, `-s`, `-E`, `-T`, `-A`, `-v`).',
  [
    inputSchema,
    async (ctx, input, io): ToolPromise => {
      const paths: string[] = pathsFrom(input) ?? [];
      const { stream } = await openInput(ctx, { paths, stdin: io.stdin });
      if (!hasFormatting(input)) {
        return { ...{ exitCode: ZERO, metadata: { paths } }, ...{ stdout: await collect(stream) } };
      }
      return textResult(await renderLines(stream, input), { paths });
    },
  ],
);
